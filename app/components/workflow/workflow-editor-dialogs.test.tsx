/**
 * The pre-run file picker's promise contract: a run waits on `pick()`, so it
 * must settle exactly once - with the file, or with null for every way out.
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { BrowseEntry, ConnectorConnection } from "~/components/workflow/run/connector-file-picker";
import type { WorkflowFileRunInput } from "~/lib/workflow-file-run-input";
import { MemoryRouter } from "react-router";

import type { PublishIdentity } from "~/components/library/publish-identity-body";
import { PreRunFileDialog, usePreRunFilePicker, WorkflowPublishDialog } from "./workflow-editor-dialogs";

const CONNECTIONS: ConnectorConnection[] = [{ id: "c1", provider: "google_drive", displayName: "Finance drive" }];
const ENTRIES: BrowseEntry[] = [
  { fileId: "f1", name: "invoice.pdf", path: "/invoice.pdf", mimeType: "application/pdf", sizeBytes: 2048, isFolder: false },
];
const LOCAL = { filename: "local.csv" } as WorkflowFileRunInput;
const REMOTE = { filename: "invoice.pdf" } as WorkflowFileRunInput;

function Harness({
  connections = CONNECTIONS,
  pickLocal = async () => LOCAL,
  download = async () => REMOTE,
  onSettled,
}: {
  connections?: ConnectorConnection[];
  pickLocal?: () => Promise<WorkflowFileRunInput | null>;
  download?: () => Promise<WorkflowFileRunInput | null>;
  onSettled: (file: WorkflowFileRunInput | null) => void;
}) {
  const picker = usePreRunFilePicker({
    hasConnections: connections.length > 0,
    pickLocal,
    downloadConnectorFile: download,
  });
  const [runs, setRuns] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setRuns((n) => n + 1);
          void picker.pick().then(onSettled);
        }}
      >
        Run {runs}
      </button>
      <PreRunFileDialog {...picker.dialog} connections={connections} onBrowse={async () => ENTRIES} />
    </>
  );
}

async function openPicker() {
  fireEvent.click(screen.getByRole("button", { name: /^Run/ }));
  return screen.findByRole("dialog", { name: "Upload a file" });
}

describe("usePreRunFilePicker + PreRunFileDialog", () => {
  it.each([
    ["Escape", () => fireEvent.keyDown(document, { key: "Escape" })],
    ["the corner X", () => fireEvent.click(screen.getByRole("button", { name: "Close" }))],
    ["the picker's own Cancel", () => fireEvent.click(screen.getByRole("button", { name: "Cancel" }))],
  ])("settles with null when dismissed with %s", async (_, dismiss) => {
    const onSettled = vi.fn();
    render(<Harness onSettled={onSettled} />);
    await openPicker();
    dismiss();
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(null));
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("settles with the local file", async () => {
    const onSettled = vi.fn();
    render(<Harness onSettled={onSettled} />);
    await openPicker();
    fireEvent.click(screen.getByRole("button", { name: "Choose local file" }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(LOCAL));
    expect(onSettled).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("settles once with the connector file, though the picker also calls its close", async () => {
    const onSettled = vi.fn();
    render(<Harness onSettled={onSettled} />);
    await openPicker();
    fireEvent.click(screen.getByRole("button", { name: /Finance drive/ }));
    fireEvent.click(await screen.findByRole("button", { name: /invoice\.pdf/ }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(REMOTE));
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("settles with null when the connector download fails", async () => {
    const onSettled = vi.fn();
    render(<Harness onSettled={onSettled} download={async () => null} />);
    await openPicker();
    fireEvent.click(screen.getByRole("button", { name: /Finance drive/ }));
    fireEvent.click(await screen.findByRole("button", { name: /invoice\.pdf/ }));
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(null));
    expect(onSettled).toHaveBeenCalledTimes(1);
  });

  it("goes straight to the device chooser when there is no storage connection", async () => {
    const onSettled = vi.fn();
    const pickLocal = vi.fn(async () => LOCAL);
    render(<Harness connections={[]} pickLocal={pickLocal} onSettled={onSettled} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /^Run/ }));
    });
    expect(pickLocal).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => expect(onSettled).toHaveBeenCalledWith(LOCAL));
  });
});

describe("WorkflowPublishDialog", () => {
  it("cannot be dismissed while publishing", () => {
    const onCancel = vi.fn();
    render(<WorkflowPublishDialog open workflowName="Triage" publishing errors={[]} onPublish={() => {}} onCancel={onCancel} />);
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("opens focused on the dialog, so a stray Enter does not publish", async () => {
    const user = userEvent.setup();
    const onPublish = vi.fn();
    render(<WorkflowPublishDialog open workflowName="Triage" publishing={false} errors={[]} onPublish={onPublish} onCancel={() => {}} />);
    const dialog = await screen.findByRole("dialog", { name: "Publish workflow" });
    await waitFor(() => expect(dialog).toHaveFocus());
    await user.keyboard("{Enter}");
    expect(onPublish).not.toHaveBeenCalled();
    await user.tab();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("lists the server's publish errors", () => {
    render(
      <WorkflowPublishDialog
        open
        workflowName="Triage"
        publishing={false}
        errors={["Step A has no incoming edge."]}
        onPublish={() => {}}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Step A has no incoming edge.");
  });

  it("shows a same-name notice only once the workflow has a name", () => {
    const identity: PublishIdentity = {
      name: "Triage",
      versionLabel: "v2",
      clash: {
        kind: "name",
        other: {
          id: "w2",
          name: "Triage",
          sourceDraftId: "d9",
          sourceVersionId: null,
          ownedByUser: true,
          publishedByName: "you",
          publishedAt: 1,
        },
      },
      previous: null,
      siblingLabels: [],
      changes: null,
      sameName: { name: "Triage", publisher: "you", publishedAt: 1, facts: "Webhook · 2 nodes", href: "/workflow/w2" },
      suggestions: ["Triage (Schedule)"],
      schedule: null,
      canRename: true,
    };
    const { rerender } = render(
      <MemoryRouter>
        <WorkflowPublishDialog open workflowName="" publishing={false} errors={[]} onPublish={() => {}} onCancel={() => {}} identity={identity} />
      </MemoryRouter>,
    );
    expect(screen.queryByText("Another workflow is called Triage")).toBeNull();
    rerender(
      <MemoryRouter>
        <WorkflowPublishDialog open workflowName="Triage" publishing={false} errors={[]} onPublish={() => {}} onCancel={() => {}} identity={identity} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Another workflow is called Triage")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish with the same name" })).toBeEnabled();
  });

  it("says plainly that a scheduled workflow published again runs twice", () => {
    const onPublish = vi.fn();
    render(
      <MemoryRouter>
        <WorkflowPublishDialog
          open
          workflowName="Invoice Intake"
          publishing={false}
          errors={[]}
          onPublish={onPublish}
          onCancel={() => {}}
          identity={{
            name: "Invoice Intake",
            versionLabel: "v3",
            clash: {
              kind: "republish",
              latest: {
                id: "w1",
                name: "Invoice Intake",
                sourceDraftId: "d1",
                sourceVersionId: null,
                ownedByUser: true,
                publishedByName: "you",
                publishedAt: 1,
              },
              count: 1,
            },
            previous: { label: null, publishedAt: 1, usage: null },
            siblingLabels: [],
            changes: [{ kind: "nodesAdded", count: 1 }],
            sameName: null,
            suggestions: [],
            schedule: { label: "Weekdays 7:00 AM", href: "/workflow/w1" },
            canRename: true,
          }}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("Changes since the last publish")).toBeInTheDocument();
    expect(screen.getByText("1 step added")).toBeInTheDocument();
    expect(
      screen.getByText(/The last one also runs Weekdays 7:00 AM\. After this publish both will run then\./),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open it" })).toHaveAttribute("href", "/workflow/w1");
    fireEvent.click(screen.getByRole("button", { name: "Publish v3" }));
    expect(onPublish).toHaveBeenCalledWith({});
  });
});
