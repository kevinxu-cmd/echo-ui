import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { WorkflowGraphView } from "~/components/workflow/canvas";
import type { CanvasGraph } from "~/components/workflow/canvas-model";
import type { RunNodeOverlay } from "~/components/workflow/run/run-map-overlay";
import type { RunStepDetail } from "~/lib/workflows.mappers";

/** trigger -> agent -> checkpoint: one node of every kind the run map draws. */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
  agents: [{ id: "a1", x: 240, y: 0, assigned: true, libraryName: "Summarizer" }],
  humans: [{ id: "h1", x: 480, y: 0 }],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" },
    { id: "e2", fromKind: "agent", fromId: "a1", toKind: "human", toId: "h1" },
  ],
};

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "s1",
    nodeId: "a1",
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...overrides,
  };
}

type GraphProps = {
  executionSteps?: RunStepDetail[];
  showRunPayloads?: boolean;
  nodeOverlays?: ReadonlyMap<string, RunNodeOverlay> | null;
  checkpointApproval?: {
    nodeId: string;
    canDecide: boolean;
    busy: boolean;
    onDecide: (decision: "approved" | "rejected") => void;
    onReview?: () => void;
  } | null;
};

function graph(props: GraphProps) {
  return (
    <WorkflowGraphView
      triggers={GRAPH.triggers}
      agents={GRAPH.agents}
      humans={GRAPH.humans ?? []}
      edges={GRAPH.edges}
      {...props}
    />
  );
}

/** Every node's own chevron, whichever way it currently points. */
function expandedFlags(): boolean[] {
  return screen
    .getAllByRole("button", { name: /node details/ })
    .map((el) => el.getAttribute("aria-expanded") === "true");
}

const waitingOverlays = new Map<string, RunNodeOverlay>([["h1", { kind: "waiting" }]]);

describe("Run executions on canvas node cards", () => {
  it("shows what the step did above its I/O", async () => {
    const user = userEvent.setup();
    render(
      graph({
        executionSteps: [
          step({
            durationMs: 2340,
            attempt: 2,
            tokenUsage: { promptTokens: 900, completionTokens: 340 },
            cost: 0.0142,
            inputData: "summarize this",
            outputData: "a summary",
          }),
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Expand all nodes" }));

    expect(screen.getByText("Succeeded")).toBeInTheDocument();
    expect(screen.getByText("2.3s · attempt 2 · 1.2k tokens · $0.0142")).toBeInTheDocument();
    expect(screen.getByText("summarize this")).toBeInTheDocument();
    expect(screen.getByText("a summary")).toBeInTheDocument();
  });

  it("puts the failure reason where the output would have been", async () => {
    const user = userEvent.setup();
    render(
      graph({
        executionSteps: [
          step({ status: "failed", outputData: "partial", error: "provider returned 500" }),
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Expand all nodes" }));

    expect(screen.getByText("Error")).toBeInTheDocument();
    expect(screen.getByText("provider returned 500")).toBeInTheDocument();
    expect(screen.queryByText("Output")).not.toBeInTheDocument();
    expect(screen.queryByText("partial")).not.toBeInTheDocument();
  });

  it("redacts the payloads but keeps the metadata when the viewer may not see them", async () => {
    const user = userEvent.setup();
    render(
      graph({
        showRunPayloads: false,
        executionSteps: [
          step({ durationMs: 450, inputData: "customer email", outputData: "refund approved" }),
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Expand all nodes" }));

    expect(screen.getByText("Payloads hidden")).toBeInTheDocument();
    expect(screen.getByText("Succeeded")).toBeInTheDocument();
    expect(screen.getByText("450ms")).toBeInTheDocument();
    expect(screen.queryByText("customer email")).not.toBeInTheDocument();
    expect(screen.queryByText("refund approved")).not.toBeInTheDocument();
  });

  it("still says why a redacted run failed - the reason is not a payload", async () => {
    const user = userEvent.setup();
    render(
      graph({
        showRunPayloads: false,
        // The BFF nulls the I/O for this viewer and keeps `error`, exactly as
        // the run inspector renders it.
        executionSteps: [step({ status: "failed", error: "provider returned 500" })],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Expand all nodes" }));

    expect(screen.getByText("provider returned 500")).toBeInTheDocument();
    expect(screen.getByText("Payloads hidden")).toBeInTheDocument();
  });

  it("lists a loop node's iterations, newest last, capped with a pointer to the inspector", async () => {
    const user = userEvent.setup();
    render(
      graph({
        executionSteps: Array.from({ length: 7 }, (_, i) =>
          step({ id: `s${i}`, loopIndex: i, startedAt: i, durationMs: 1200 }),
        ),
      }),
    );
    await user.click(screen.getByRole("button", { name: "Expand all nodes" }));

    expect(screen.getByText("Executions")).toBeInTheDocument();
    expect(screen.getByText("+2 more in inspector")).toBeInTheDocument();
    expect(screen.getByText("#3")).toBeInTheDocument();
    expect(screen.getByText("#7")).toBeInTheDocument();
    expect(screen.queryByText("#1")).not.toBeInTheDocument();
  });
});

describe("On-node checkpoint decisions", () => {
  const waitingStep = step({ id: "sh", nodeId: "h1", nodeType: "checkpoint", status: "waiting" });

  it("sends the decision the viewer clicks while the checkpoint waits", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(
      graph({
        executionSteps: [waitingStep],
        nodeOverlays: waitingOverlays,
        checkpointApproval: { nodeId: "h1", canDecide: true, busy: false, onDecide },
      }),
    );

    const reject = screen.getByRole("button", { name: "Reject checkpoint" });
    const approve = screen.getByRole("button", { name: "Approve checkpoint" });

    await user.click(approve);
    expect(onDecide).toHaveBeenCalledWith("approved");
    await user.click(reject);
    expect(onDecide).toHaveBeenCalledWith("rejected");
    expect(onDecide).toHaveBeenCalledTimes(2);
  });

  it("never lets a decision select or drag the node underneath it", async () => {
    const user = userEvent.setup();
    const onSelectNode = vi.fn();
    const onDecide = vi.fn();
    render(
      <WorkflowGraphView
        triggers={GRAPH.triggers}
        agents={GRAPH.agents}
        humans={GRAPH.humans ?? []}
        edges={GRAPH.edges}
        executionSteps={[waitingStep]}
        nodeOverlays={waitingOverlays}
        onSelectNode={onSelectNode}
        checkpointApproval={{ nodeId: "h1", canDecide: true, busy: false, onDecide }}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Approve checkpoint" }));

    expect(onDecide).toHaveBeenCalledWith("approved");
    expect(onSelectNode).not.toHaveBeenCalled();
  });

  it("decides from the keyboard without the node's own Enter handler eating it", async () => {
    const user = userEvent.setup();
    const onSelectNode = vi.fn();
    const onDecide = vi.fn();
    render(
      <WorkflowGraphView
        triggers={GRAPH.triggers}
        agents={GRAPH.agents}
        humans={GRAPH.humans ?? []}
        edges={GRAPH.edges}
        executionSteps={[waitingStep]}
        nodeOverlays={waitingOverlays}
        onSelectNode={onSelectNode}
        checkpointApproval={{ nodeId: "h1", canDecide: true, busy: false, onDecide }}
      />,
    );

    // The read-only node shell is itself role=button and activates on Enter.
    screen.getByRole("button", { name: "Approve checkpoint" }).focus();
    await user.keyboard("{Enter}");

    expect(onDecide).toHaveBeenCalledWith("approved");
    expect(onSelectNode).not.toHaveBeenCalled();
  });

  it("disables both buttons while a decision is in flight or the viewer cannot decide", () => {
    const onDecide = vi.fn();
    const { rerender } = render(
      graph({
        executionSteps: [waitingStep],
        nodeOverlays: waitingOverlays,
        checkpointApproval: { nodeId: "h1", canDecide: true, busy: true, onDecide },
      }),
    );
    expect(screen.getByRole("button", { name: "Approve checkpoint" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Reject checkpoint" })).toBeDisabled();

    rerender(
      graph({
        executionSteps: [waitingStep],
        nodeOverlays: waitingOverlays,
        checkpointApproval: { nodeId: "h1", canDecide: false, busy: false, onDecide },
      }),
    );
    expect(screen.getByRole("button", { name: "Approve checkpoint" })).toBeDisabled();
  });

  it("offers only Review when the checkpoint holds an email, so it is never approved unseen", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    const onReview = vi.fn();
    render(
      graph({
        executionSteps: [waitingStep],
        nodeOverlays: waitingOverlays,
        checkpointApproval: { nodeId: "h1", canDecide: true, busy: false, onDecide, onReview },
      }),
    );

    expect(screen.queryByRole("button", { name: "Approve checkpoint" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reject checkpoint" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Review" }));
    expect(onReview).toHaveBeenCalledTimes(1);
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("shows no decision buttons on a checkpoint that is not waiting", () => {
    render(
      graph({
        executionSteps: [step({ id: "sh", nodeId: "h1", nodeType: "checkpoint" })],
        nodeOverlays: new Map<string, RunNodeOverlay>([["h1", { kind: "succeeded" }]]),
        checkpointApproval: { nodeId: "h1", canDecide: true, busy: false, onDecide: vi.fn() },
      }),
    );

    expect(screen.queryByRole("button", { name: "Approve checkpoint" })).not.toBeInTheDocument();
  });

  it("shows no decision buttons when the host offers no decision path", () => {
    render(graph({ executionSteps: [waitingStep], nodeOverlays: waitingOverlays }));

    expect(screen.queryByRole("button", { name: "Approve checkpoint" })).not.toBeInTheDocument();
  });
});

describe("Node expansion during a run", () => {
  it("keeps every node collapsed as executions land, until the viewer opens one", async () => {
    const user = userEvent.setup();
    const { rerender } = render(graph({ executionSteps: [] }));

    rerender(graph({ executionSteps: [step({ status: "succeeded", durationMs: 900 })] }));
    rerender(
      graph({
        executionSteps: [
          step({ status: "succeeded", durationMs: 900 }),
          step({ id: "sh", nodeId: "h1", nodeType: "checkpoint", status: "waiting" }),
        ],
        nodeOverlays: waitingOverlays,
      }),
    );
    expect(expandedFlags()).toEqual([false, false, false]);

    await user.click(screen.getAllByRole("button", { name: /node details/ })[1]);
    expect(expandedFlags()).toEqual([false, true, false]);
  });
});
