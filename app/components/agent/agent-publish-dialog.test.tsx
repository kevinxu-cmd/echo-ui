/**
 * The publish dialog's in-flight state — publishing can take a while
 * server-side, so while `publishing` is true the dialog must say so and
 * refuse dismissal instead of closing into a silent page.
 */

import type { ReactElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import { AgentPublishDialog } from "~/components/agent/agent-publish-dialog";
import type { PublishIdentity } from "~/components/library/publish-identity-body";

function renderInRouter(ui: ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>);
}

const ANALYST_V3 = {
  id: "a1",
  name: "Analyst",
  sourceDraftId: "d1",
  sourceVersionId: "ver-3",
  ownedByUser: true,
  publishedByName: "you",
  publishedAt: Date.UTC(2026, 10, 13, 16, 2),
};

const REPUBLISH: PublishIdentity = {
  name: "Analyst",
  versionLabel: "v4",
  clash: { kind: "republish", latest: ANALYST_V3, count: 2 },
  previous: { label: "v3", publishedAt: ANALYST_V3.publishedAt, usage: "14 chats" },
  siblingLabels: ["v3", "v1"],
  changes: [
    { kind: "model", from: "gemini/flash", to: "gemini/gemini-pro" },
    { kind: "toolsAdded", tools: ["gmail.send"] },
  ],
  sameName: null,
  suggestions: [],
  schedule: null,
  canRename: true,
};

const SAME_NAME: PublishIdentity = {
  ...REPUBLISH,
  versionLabel: "v2",
  clash: {
    kind: "name",
    other: { ...ANALYST_V3, id: "a2", sourceDraftId: "d9", ownedByUser: false, publishedByName: "Dana" },
  },
  previous: null,
  siblingLabels: [],
  changes: null,
  sameName: {
    name: "Analyst",
    publisher: "Dana",
    publishedAt: Date.UTC(2026, 10, 10),
    facts: "claude-sonnet · 40 chats",
    href: "/agent-library/a2",
  },
  suggestions: ["Analyst (gemini-pro)"],
};

const READY: { id: string; label: string; met: boolean }[] = [
  { id: "name", label: "Name", met: true },
];

describe("AgentPublishDialog", () => {
  it("publishes on confirm when ready", () => {
    const onPublish = vi.fn();
    render(
      <AgentPublishDialog
        open
        agentName="Analyst"
        readiness={READY}
        onPublish={onPublish}
        onCancel={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(onPublish).toHaveBeenCalledTimes(1);
  });

  it("while publishing: shows progress, disables the buttons, and ignores Escape", () => {
    const onPublish = vi.fn();
    const onCancel = vi.fn();
    render(
      <AgentPublishDialog
        open
        agentName="Analyst"
        readiness={READY}
        publishing
        onPublish={onPublish}
        onCancel={onCancel}
      />,
    );

    const publish = screen.getByRole("button", { name: "Publishing…" });
    expect(publish).toBeDisabled();
    fireEvent.click(publish);
    expect(onPublish).not.toHaveBeenCalled();

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Publish agent" })).toHaveAttribute("aria-busy", "true");
  });

  it("cancels from the footer, the corner X and Escape when idle", () => {
    const onCancel = vi.fn();
    render(
      <AgentPublishDialog open agentName="Analyst" readiness={READY} onPublish={() => {}} onCancel={onCancel} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(3);
  });

  it("keeps Publish disabled until every requirement is met", () => {
    const onPublish = vi.fn();
    render(
      <AgentPublishDialog
        open
        agentName="Analyst"
        readiness={[...READY, { id: "prompt", label: "System prompt", met: false }]}
        onPublish={onPublish}
        onCancel={() => {}}
      />,
    );
    expect(screen.getByText("Finish before publishing")).toBeInTheDocument();
    const publish = screen.getByRole("button", { name: "Publish" });
    expect(publish).toBeDisabled();
    fireEvent.click(publish);
    expect(onPublish).not.toHaveBeenCalled();
  });

  it("leads a republish with what changed, preselects a new version, and says who stays on the last one", () => {
    const onPublish = vi.fn();
    renderInRouter(
      <AgentPublishDialog open agentName="Analyst" readiness={READY} onPublish={onPublish} onCancel={() => {}} identity={REPUBLISH} />,
    );
    expect(screen.getByText("Adds a new agent to the library. Nothing already published changes.")).toBeInTheDocument();
    expect(screen.getByText("Changes since v3")).toBeInTheDocument();
    expect(screen.getByText("gemini-pro")).toBeInTheDocument();
    expect(screen.getByText("Added Gmail send")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /New version of Analyst/ })).toBeChecked();
    expect(screen.getByText("Same name. It appears as v4 beside v1 and v3.")).toBeInTheDocument();
    expect(screen.getByText("v3 has 14 chats. They stay on v3.")).toBeInTheDocument();
    // A republish names its baseline in the summary, so the "From draft" chip goes.
    expect(screen.queryByText("From draft")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Publish v4" }));
    expect(onPublish).toHaveBeenCalledWith({});
  });

  it("publishes a separate variant under the name typed in the dialog", () => {
    const onPublish = vi.fn();
    renderInRouter(
      <AgentPublishDialog open agentName="Analyst" readiness={READY} onPublish={onPublish} onCancel={() => {}} identity={REPUBLISH} />,
    );
    fireEvent.click(screen.getByRole("radio", { name: /Separate variant/ }));
    const name = screen.getByRole("textbox", { name: "Name" });
    fireEvent.change(name, { target: { value: "  " } });
    expect(screen.getByRole("button", { name: "Publish v4" })).toBeDisabled();
    fireEvent.change(name, { target: { value: "Analyst (Pro)" } });
    fireEvent.click(screen.getByRole("button", { name: "Rename and publish" }));
    expect(onPublish).toHaveBeenCalledWith({ name: "Analyst (Pro)" });
  });

  it("offers no variant when the version cannot be renamed from here", () => {
    renderInRouter(
      <AgentPublishDialog
        open
        agentName="Analyst"
        readiness={READY}
        onPublish={() => {}}
        onCancel={() => {}}
        identity={{ ...REPUBLISH, canRename: false }}
      />,
    );
    expect(screen.queryByRole("radio", { name: /Separate variant/ })).toBeNull();
  });

  it("shows a same-name agent calmly, with its owner, and lets the name change in place", () => {
    const onPublish = vi.fn();
    renderInRouter(
      <AgentPublishDialog open agentName="Analyst" readiness={READY} onPublish={onPublish} onCancel={() => {}} identity={SAME_NAME} />,
    );
    expect(screen.getByText("Another agent is called Analyst")).toBeInTheDocument();
    expect(screen.getByText(/Dana · /)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open/ })).toHaveAttribute("href", "/agent-library/a2");
    expect(screen.queryByText(/already taken|Publish anyway/)).toBeNull();
    expect(screen.getByRole("button", { name: "Publish with the same name" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Analyst (gemini-pro)" }));
    fireEvent.click(screen.getByRole("button", { name: "Rename and publish" }));
    expect(onPublish).toHaveBeenCalledWith({ name: "Analyst (gemini-pro)" });
  });

  it("mentions a same-name agent alongside a republish", () => {
    renderInRouter(
      <AgentPublishDialog
        open
        agentName="Analyst"
        readiness={READY}
        onPublish={() => {}}
        onCancel={() => {}}
        identity={{ ...REPUBLISH, sameName: SAME_NAME.sameName }}
      />,
    );
    expect(screen.getByText("Dana also published something called Analyst.")).toBeInTheDocument();
  });
});
