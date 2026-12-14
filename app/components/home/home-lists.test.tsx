import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AttentionRow } from "~/components/home/home-core";
import type { RunPreview } from "~/components/home/run-preview-core";
import { serializeReviewPayload, type EmailReview } from "~/lib/review-payload";

import { HomeAttentionList } from "./home-attention-list";
import { HomeReviewPanel } from "./home-review-panel";

const NOW = 1_700_000_000_000;

function runRow(id: string, kind: AttentionRow["kind"], title: string, createdBy = "me"): AttentionRow {
  return {
    id: `run:${id}`,
    kind,
    title,
    href: `/workflow/w1?tab=runs&run=${id}`,
    at: NOW - 2 * 3_600_000,
    runId: id,
    createdBy,
    waitingStep: kind === "waiting" ? { id: `step-${id}`, nodeType: "checkpoint" } : undefined,
  };
}

function preview(runId: string, overrides: Partial<RunPreview> = {}): RunPreview {
  return {
    runId,
    workflowId: "w1",
    workflowName: "Invoice sync",
    runNumber: 7,
    status: "waiting",
    triggerType: "manual",
    createdByName: "Org Admin",
    startedAt: NOW - 3_600_000,
    createdAt: NOW - 3_600_000,
    graph: {
      nodes: [
        { id: "t", type: "trigger", label: "Trigger", status: "done", durationMs: 100 },
        { id: "draft", type: "agent", label: "Draft email", status: "done", durationMs: 4000 },
        { id: "approve", type: "checkpoint", label: "Approve email", status: "waiting", durationMs: null },
        { id: "send", type: "agent", label: "Send email", status: "pending", durationMs: null },
      ],
      edges: [[0, 1], [1, 2], [2, 3]],
    },
    focusStep: {
      id: `step-${runId}`,
      nodeId: "approve",
      nodeType: "checkpoint",
      agentId: null,
      agentName: null,
      status: "waiting",
      inputData: "Hello Mei",
      outputData: null,
      model: null,
      routedTo: null,
      loopIndex: null,
      attempt: 1,
      error: null,
      tokenUsage: null,
      cost: null,
      driftScore: null,
      driftFsmState: null,
      startedAt: null,
      completedAt: null,
      durationMs: null,
    },
    focusLabel: "Approve email",
    error: null,
    rerunCandidates: [{ nodeId: "draft", label: "Draft email" }],
    payloadsVisible: true,
    reviewFiles: [],
    ...overrides,
  };
}

describe("HomeAttentionList", () => {
  it("opens a workflow row in the panel, naming the step it is stuck on", () => {
    const onOpen = vi.fn();
    const row = runRow("r1", "waiting", "Invoice sync");
    render(
      <MemoryRouter>
        <HomeAttentionList rows={[row]} now={NOW} previews={{ r1: preview("r1") }} selectedRowId={null} onOpen={onOpen} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Waiting for your approval at Approve email")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "2 of 4 steps done, waiting at Approve email" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Review: Invoice sync/ }));
    expect(onOpen).toHaveBeenCalledWith(row);
  });

  it("keeps a chat row a plain link", () => {
    const row: AttentionRow = { id: "chat:c1", kind: "severeDrift", title: "Pricing chat", href: "/c/c1", at: NOW };
    render(
      <MemoryRouter>
        <HomeAttentionList rows={[row]} now={NOW} previews={{}} selectedRowId={null} onOpen={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: /^Open: Pricing chat/ })).toHaveAttribute("href", "/c/c1");
  });

  it("filters waiting from failed once both are present", () => {
    render(
      <MemoryRouter>
        <HomeAttentionList
          rows={[runRow("r1", "waiting", "Invoice sync"), runRow("r2", "failed", "Lead scoring")]}
          now={NOW}
          previews={{}}
          selectedRowId={null}
          onOpen={vi.fn()}
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Failed/, pressed: false }));
    expect(screen.queryByText("Invoice sync")).toBeNull();
    expect(screen.getByText("Lead scoring")).toBeInTheDocument();
  });
});

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ json: async () => ({ ok: true, runId: "r1", status: "pending" }) });
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function lastForm(): FormData {
  const calls = fetchMock.mock.calls;
  return calls[calls.length - 1][1].body as FormData;
}

function renderPanel(
  row: AttentionRow,
  runPreview: RunPreview | null,
  viewerId = "me",
  extra: { previewUnavailable?: boolean; emailInPlace?: boolean } = {},
) {
  const onResolved = vi.fn();
  const panel = (preview: RunPreview | null): ReactElement => (
    <MemoryRouter>
      <HomeReviewPanel
        row={row}
        preview={preview}
        previewUnavailable={extra.previewUnavailable ?? false}
        focusActions={false}
        emailInPlace={extra.emailInPlace}
        now={NOW}
        viewerId={viewerId}
        position={{ index: 1, total: 2 }}
        nextTitle="Lead scoring"
        onPrev={vi.fn()}
        onNext={vi.fn()}
        onClose={vi.fn()}
        onResolved={onResolved}
      />
    </MemoryRouter>
  );
  const view = render(panel(runPreview));
  return { onResolved, rerenderWith: (preview: RunPreview | null) => view.rerender(panel(preview)) };
}

describe("HomeReviewPanel", () => {
  it("approves with the reviewer's edit and comment", async () => {
    const { onResolved } = renderPanel(runRow("r1", "waiting", "Invoice sync"), preview("r1"));
    fireEvent.change(screen.getByLabelText("Input under review"), { target: { value: "Hello Mei, edited" } });
    fireEvent.change(screen.getByLabelText("Decision comment"), { target: { value: "Softened the tone" } });
    fireEvent.click(screen.getByRole("button", { name: "Approve with edits" }));
    await waitFor(() => expect(onResolved).toHaveBeenCalledWith("run:r1"));
    const form = lastForm();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/workflow-run");
    expect(form.get("intent")).toBe("stepDecision");
    expect(form.get("stepId")).toBe("step-r1");
    expect(form.get("decision")).toBe("approved");
    expect(form.get("editedInput")).toBe("Hello Mei, edited");
    expect(form.get("comment")).toBe("Softened the tone");
  });

  it("sends no edit when the preview arrives after the panel opened", async () => {
    const { onResolved, rerenderWith } = renderPanel(runRow("r1", "waiting", "Invoice sync"), null);
    rerenderWith(preview("r1"));
    expect(screen.getByLabelText("Input under review")).toHaveValue("Hello Mei");
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(onResolved).toHaveBeenCalled());
    expect(lastForm().get("editedInput")).toBeNull();
  });

  it("points at the run page when the run cannot be previewed", () => {
    renderPanel(runRow("r1", "waiting", "Invoice sync"), null, "me", { previewUnavailable: true });
    expect(screen.getByText(/could not be loaded here/)).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "View run" })[0]).toHaveAttribute(
      "href",
      "/workflow/w1?tab=runs&run=r1",
    );
  });

  it("sends an email approval to the run page's review, with Approve's weight and no decision here", () => {
    const row = runRow("r1", "waiting", "Invoice sync");
    renderPanel({ ...row, waitingStep: { id: "step-r1", nodeType: "checkpoint", reviewFormat: "email" } }, preview("r1"));
    expect(screen.queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
    const review = screen.getByRole("link", { name: "Review Invoice sync" });
    expect(review).toHaveAttribute("href", "/workflow/w1?tab=runs&run=r1");
    expect(review).toHaveClass("bg-[var(--button-primary-fill)]");
  });

  describe("with an email approval reviewed in place", () => {
    const emailRow: AttentionRow = {
      ...runRow("r1", "waiting", "Invoice sync"),
      waitingStep: { id: "step-r1", nodeType: "checkpoint", reviewFormat: "email" },
    };
    const emailPreview = (email: Partial<EmailReview> = {}): RunPreview => {
      const base = preview("r1");
      const payload: EmailReview = {
        format: "email",
        status: "ready",
        to: ["mei@example.com"],
        cc: [],
        subject: "Booking confirmation",
        body: "Hello Mei",
        attachments: ["11111111-1111-4111-8111-111111111111"],
        notes: [],
        ...email,
      };
      return {
        ...base,
        focusStep: { ...base.focusStep!, inputData: serializeReviewPayload(payload) },
        reviewFiles: [{ fileId: "11111111-1111-4111-8111-111111111111", filename: "bc.pdf" }],
      };
    };

    it("shows the email with its attachment by name and approves it as shown", async () => {
      const { onResolved } = renderPanel(emailRow, emailPreview(), "me", { emailInPlace: true });
      expect(screen.queryByLabelText("Input under review")).toBeNull();
      expect(screen.queryByRole("link", { name: "Review Invoice sync" })).toBeNull();
      expect(screen.getByDisplayValue("Booking confirmation")).toBeInTheDocument();
      expect(screen.getByText("bc.pdf")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Approve" }));
      await waitFor(() => expect(onResolved).toHaveBeenCalledWith("run:r1"));
      expect(lastForm().get("decision")).toBe("approved");
      expect(lastForm().get("editedInput")).toBeNull();
    });

    it("sends the edited email", async () => {
      const { onResolved } = renderPanel(emailRow, emailPreview(), "me", { emailInPlace: true });
      fireEvent.change(screen.getByDisplayValue("Booking confirmation"), { target: { value: "Booking advice" } });
      fireEvent.click(screen.getByRole("button", { name: "Approve with edits" }));
      await waitFor(() => expect(onResolved).toHaveBeenCalled());
      expect(JSON.parse(lastForm().get("editedInput") as string)).toMatchObject({
        subject: "Booking advice",
        to: ["mei@example.com"],
      });
    });

    it("keeps Approve off, and says why, until there is a recipient", () => {
      renderPanel(emailRow, emailPreview({ to: [] }), "me", { emailInPlace: true });
      const approve = screen.getByRole("button", { name: "Approve" });
      expect(approve).toBeDisabled();
      expect(approve).toHaveAccessibleDescription("Add a recipient in To to approve.");
      expect(screen.getByRole("button", { name: "Reject" })).toBeEnabled();
    });

    it("sends a blocked email only once the reviewer overrides it", async () => {
      const { onResolved } = renderPanel(emailRow, emailPreview({ status: "blocked", notes: ["Rate missing"] }), "me", {
        emailInPlace: true,
      });
      expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
      fireEvent.click(screen.getByRole("checkbox"));
      fireEvent.click(screen.getByRole("button", { name: /^Approve/ }));
      await waitFor(() => expect(onResolved).toHaveBeenCalled());
      expect(JSON.parse(lastForm().get("editedInput") as string)).toMatchObject({ status: "ready" });
    });

    it("shows someone else's email read-only, with nothing to decide", () => {
      renderPanel({ ...emailRow, createdBy: "someone-else" }, emailPreview(), "me", { emailInPlace: true });
      expect(screen.getByText("Booking confirmation")).toBeInTheDocument();
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.queryByRole("button", { name: /^(Approve|Reject)/ })).toBeNull();
    });
  });

  it("rejects without sending an edit", async () => {
    const { onResolved } = renderPanel(runRow("r1", "waiting", "Invoice sync"), preview("r1"));
    fireEvent.change(screen.getByLabelText("Input under review"), { target: { value: "changed" } });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(onResolved).toHaveBeenCalled());
    expect(lastForm().get("decision")).toBe("rejected");
    expect(lastForm().get("editedInput")).toBeNull();
  });

  it("re-runs the chosen earlier steps", async () => {
    renderPanel(runRow("r1", "waiting", "Invoice sync"), preview("r1"));
    fireEvent.click(screen.getByRole("button", { name: "Re-run an earlier step first" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Draft email" }));
    fireEvent.click(screen.getByRole("button", { name: "Re-run selected" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(lastForm().get("intent")).toBe("rerunCheckpoint");
    expect(lastForm().get("nodeIds")).toBe("draft");
  });

  it("retries a failure by resuming it", async () => {
    const { onResolved } = renderPanel(
      runRow("r2", "failed", "Lead scoring"),
      preview("r2", { status: "failed", error: "Tool timed out", focusLabel: "Score lead" }),
    );
    expect(screen.getByText("Tool timed out")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(onResolved).toHaveBeenCalled());
    expect(lastForm().get("intent")).toBe("retryRun");
    expect(lastForm().get("mode")).toBe("resume");
  });

  it("keeps the row when the server refuses", async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ ok: false, error: "Nope" }) });
    const { onResolved } = renderPanel(runRow("r1", "waiting", "Invoice sync"), preview("r1"));
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByRole("button", { name: "Approve" })).not.toBeDisabled());
    expect(onResolved).not.toHaveBeenCalled();
  });

  it("offers someone else's run only a way to look at it", () => {
    renderPanel(runRow("r1", "waiting", "Invoice sync", "someone-else"), preview("r1"));
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.getByRole("link", { name: "View run" })).toBeInTheDocument();
    expect(screen.getByLabelText("Input under review")).toBeDisabled();
  });
});
