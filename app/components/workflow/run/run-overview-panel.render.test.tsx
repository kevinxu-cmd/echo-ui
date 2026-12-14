import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { useApprovalDraft } from "~/components/workflow/checkpoint-approval-card";
import { serializeReviewPayload, type EmailReview } from "~/lib/review-payload";
import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";
import { RunOverviewPanel, type RunOverviewApproval } from "./run-overview-panel";
import type { WorkflowConnectors } from "./use-workflow-connectors";

function step(over: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-1",
    nodeId: "save",
    nodeType: "file_download",
    agentId: null,
    agentName: null,
    status: "waiting",
    inputData: null,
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
    ...over,
  };
}

function detail(over: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "run-1",
    workflowId: "wf-1",
    workflowName: "Refund triage",
    runNumber: 3,
    versionId: "ver-1",
    versionNumber: 1,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "failed",
    triggerType: "manual",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: 1200,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: "Ada",
    createdAt: 1_000,
    startedAt: 1_000,
    completedAt: 2_200,
    steps: [],
    events: [],
    actions: [],
    ...over,
  };
}

const baseProps = {
  steps: [],
  status: null,
  runError: null,
  streaming: false,
  onSelectNode: () => {},
  approval: null,
};

describe("RunOverviewPanel", () => {
  it("marks the sections it is still waiting on busy until the run detail lands", () => {
    const { container } = render(<RunOverviewPanel {...baseProps} detail={null} />);
    expect(container.querySelectorAll('section[aria-busy="true"]')).toHaveLength(2);
  });

  it("announces a failed run and jumps to the node it failed on", async () => {
    const user = userEvent.setup();
    const onSelectNode = vi.fn();
    render(
      <RunOverviewPanel
        {...baseProps}
        detail={detail()}
        onSelectNode={onSelectNode}
        runError={{ type: "TimeoutError", message: "The step did not answer in time.", sourceNodeId: "billing" }}
      />,
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("TimeoutError");
    expect(alert).toHaveTextContent("The step did not answer in time.");
    await user.click(screen.getByRole("button", { name: "Jump to failed node" }));
    expect(onSelectNode).toHaveBeenCalledWith("billing");
  });

  it("announces unreachable connected storage with a working retry, but not a preset failure that was already there", async () => {
    const user = userEvent.setup();
    const load = vi.fn();
    const connectors: WorkflowConnectors = {
      connections: [],
      loadFailed: true,
      load,
      browse: async () => [],
      downloadFile: async () => {
        throw new Error("not used");
      },
    };
    render(
      <RunOverviewPanel
        {...baseProps}
        detail={detail({ status: "waiting" })}
        fileUploadAction={{
          step: step({ outputData: JSON.stringify({ preset_error: "Couldn't open the folder." }) }),
          canDecide: true,
          busy: false,
          onUpload: () => {},
          connectors,
        }}
      />,
    );

    expect(screen.getByText(/The destination didn't work: Couldn't open the folder\./)).toBeInTheDocument();
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toHaveTextContent("Could not load connected storage.");
    load.mockClear();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(load).toHaveBeenCalledTimes(1);
  });
});

const blocked: EmailReview = {
  format: "email",
  status: "blocked",
  to: ["NWT-陳美玲 <meiling_chen@northwind-trading.example>"],
  cc: [],
  subject: "裝船通知／S/O:8387",
  body: "Dear NWT-陳美玲\n\nThanks.",
  attachments: [],
  notes: ["Shipper mismatch: the contact note is for 北風貿易."],
};

function checkpoint(inputData: string): RunStepDetail {
  return step({ nodeId: "node-1", nodeType: "checkpoint", inputData, startedAt: 1 });
}

const NODE_NAMES = new Map([
  ["node-1", "Approve reply"],
  ["save", "Add the invoice"],
]);

function renderPanel(waiting: RunStepDetail, { canDecide = true, showPayloads = true } = {}) {
  const handlers = { onDecision: vi.fn(), onRerun: vi.fn(), onOpenReview: vi.fn() };
  function Host() {
    const [draft, onDraftChange] = useApprovalDraft(waiting.id);
    const approval: RunOverviewApproval = {
      step: waiting,
      canDecide,
      busy: false,
      ...handlers,
      draft,
      onDraftChange,
    };
    return (
      <RunOverviewPanel
        {...baseProps}
        detail={null}
        steps={[waiting]}
        status="waiting"
        approval={approval}
        showPayloads={showPayloads}
        nodeNames={NODE_NAMES}
      />
    );
  }
  render(<Host />);
  return handlers;
}

const OVERRIDE = "I've checked this. Send anyway.";

describe("RunOverviewPanel approval", () => {
  it("marks the wait the way Home does: the step as heading and a Your turn pill, with no card of its own", () => {
    renderPanel(checkpoint("Send it?"));
    const section = screen.getByRole("region", { name: "Approval needed for Approve reply" });
    expect(within(section).getByRole("heading", { name: "Approve reply, Approval" }).nextElementSibling?.textContent).toBe("Your turn");
    expect(within(section).queryByRole("region")).toBeNull();
    expect(screen.queryByText("Approval needed")).toBeNull();
  });

  it("read-only: no Your turn pill for a viewer who cannot decide", () => {
    renderPanel(checkpoint("Send it?"), { canDecide: false });
    expect(screen.getByRole("region", { name: "Approval needed for Approve reply" })).toBeVisible();
    expect(screen.queryByText("Your turn")).toBeNull();
  });

  it("gives a file wait the same section", () => {
    render(
      <RunOverviewPanel
        {...baseProps}
        detail={null}
        steps={[]}
        status="waiting"
        approval={null}
        nodeNames={NODE_NAMES}
        fileUploadAction={{ step: step({ nodeType: "file_upload" }), canDecide: true, busy: false, onUpload: vi.fn() }}
      />,
    );
    const section = screen.getByRole("region", { name: "File upload needed for Add the invoice" });
    expect(within(section).getByText("Your turn")).toBeVisible();
    expect(within(section).getByRole("button", { name: "Choose file" })).toBeVisible();
  });

  it("forwards the card's editedInput to onDecision", async () => {
    const approval = renderPanel(checkpoint(serializeReviewPayload(blocked)));
    await userEvent.click(screen.getByRole("checkbox", { name: OVERRIDE }));
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(approval.onDecision).toHaveBeenCalledWith(
      "step-1",
      "approved",
      "",
      serializeReviewPayload({ ...blocked, status: "ready" }),
    );
  });

  it("read-only: an email shows the warning and the sheet without the override", () => {
    renderPanel(checkpoint(serializeReviewPayload(blocked)), { canDecide: false });
    expect(screen.getByText("The drafting step says not to send this email")).toBeVisible();
    expect(screen.getByText(blocked.subject)).toBeVisible();
    expect(screen.queryByRole("checkbox", { name: OVERRIDE })).toBeNull();
    expect(screen.queryByText("Input under review")).toBeNull();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("read-only: other input keeps the raw block", () => {
    renderPanel(checkpoint("STATUS: blocked\nTo: someone"), { canDecide: false });
    expect(screen.getByText("Input under review")).toBeVisible();
    expect(screen.queryByText("Subject")).toBeNull();
  });

  it("read-only: redacted payloads show neither the email nor the raw block", () => {
    renderPanel(checkpoint(serializeReviewPayload(blocked)), { canDecide: false, showPayloads: false });
    expect(screen.queryByText(blocked.subject)).toBeNull();
    expect(screen.queryByText("The drafting step says not to send this email")).toBeNull();
    expect(screen.queryByText("Input under review")).toBeNull();
    expect(screen.getByText("Waiting on the run's owner to decide.")).toBeVisible();
  });
});
