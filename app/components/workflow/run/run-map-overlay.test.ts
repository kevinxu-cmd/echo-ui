import { describe, expect, it } from "vitest";

import {
  deriveEdgeOverlays,
  deriveIterationBadges,
  deriveNodeOverlays,
  type RunEdgeRef,
} from "~/components/workflow/run/run-map-overlay";
import { groupExecutionsByNode } from "~/lib/workflow-executions";
import type { RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";

let stepSeq = 0;

function step(overrides: Partial<RunStepDetail> & Pick<RunStepDetail, "nodeId">): RunStepDetail {
  return {
    id: `step-${++stepSeq}`,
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

const edge = (id: string, source: string, target: string): RunEdgeRef => ({ id, source, target });

describe("deriveNodeOverlays - unexecuted nodes", () => {
  it("marks unexecuted graph nodes pending while the run is live", () => {
    for (const status of ["pending", "running", "waiting"] as const) {
      const overlays = deriveNodeOverlays([], ["trigger_1", "agent_1"], status);
      expect(overlays.get("trigger_1")).toEqual({ kind: "pending" });
      expect(overlays.get("agent_1")).toEqual({ kind: "pending" });
    }
  });

  it("marks unexecuted graph nodes skipped once the run is terminal", () => {
    // Only a cleanly finished run may claim "route not taken"; a run that
    // failed/cancelled/rejected simply never reached the node.
    const overlays = deriveNodeOverlays([], ["agent_1"], "succeeded");
    expect(overlays.get("agent_1")).toEqual({ kind: "skipped", reason: "condition" });
    for (const status of ["failed", "cancelled", "rejected"] as const) {
      const stopped = deriveNodeOverlays([], ["agent_1"], status);
      expect(stopped.get("agent_1")).toEqual({ kind: "skipped", reason: "unreached" });
    }
  });

  it("never marks an executed node skipped, even in a terminal run", () => {
    const overlays = deriveNodeOverlays(
      [step({ nodeId: "agent_1", status: "succeeded" })],
      ["agent_1", "agent_2"],
      "failed",
    );
    expect(overlays.get("agent_1")).toEqual({ kind: "succeeded" });
    expect(overlays.get("agent_2")).toEqual({ kind: "skipped", reason: "unreached" });
  });
});

describe("deriveNodeOverlays - executed nodes", () => {

  it("uses the earliest running startedAt across concurrent iterations, null when unknown", () => {
    const overlays = deriveNodeOverlays(
      [
        step({ nodeId: "n", status: "running", startedAt: 3_000, loopIndex: 1 }),
        step({ nodeId: "n", status: "running", startedAt: 2_000, loopIndex: 0 }),
      ],
      ["n"],
      "running",
    );
    expect(overlays.get("n")).toEqual({ kind: "running", startedAt: 2_000 });

    const unknown = deriveNodeOverlays(
      [step({ nodeId: "n", status: "running", startedAt: null })],
      ["n"],
      "running",
    );
    expect(unknown.get("n")).toEqual({ kind: "running", startedAt: null });
  });

  it("applies display precedence failed > waiting > running > rejected > cancelled", () => {
    const build = (statuses: WorkflowRunStatus[]) =>
      deriveNodeOverlays(
        statuses.map((status, i) => step({ nodeId: "n", status, loopIndex: i, startedAt: 1_000 + i })),
        ["n"],
        "running",
      ).get("n");
    expect(build(["succeeded", "failed", "waiting"])).toEqual({ kind: "failed" });
    expect(build(["running", "waiting"])).toEqual({ kind: "waiting" });
    expect(build(["cancelled", "running", "succeeded"])).toMatchObject({ kind: "running" });
    expect(build(["cancelled", "rejected"])).toEqual({ kind: "rejected" });
    expect(build(["succeeded", "cancelled"])).toEqual({ kind: "cancelled" });
  });

  it("keeps a failed loop iteration visible even when a later iteration succeeded", () => {
    const overlays = deriveNodeOverlays(
      [
        step({ nodeId: "loop_body", status: "failed", loopIndex: 0, startedAt: 1_000 }),
        step({ nodeId: "loop_body", status: "succeeded", loopIndex: 1, startedAt: 2_000 }),
      ],
      ["loop_body"],
      "succeeded",
    );
    expect(overlays.get("loop_body")).toEqual({ kind: "failed" });
  });

  it("lets the latest execution win between succeeded and pending (loop progression)", () => {
    const overlays = deriveNodeOverlays(
      [
        step({ nodeId: "loop_body", status: "succeeded", loopIndex: 0, startedAt: 1_000 }),
        step({ nodeId: "loop_body", status: "succeeded", loopIndex: 1, startedAt: 2_000 }),
        step({ nodeId: "loop_body", status: "pending", loopIndex: 2, startedAt: null }),
      ],
      ["loop_body"],
      "running",
    );
    expect(overlays.get("loop_body")).toEqual({ kind: "pending" });

    const settled = deriveNodeOverlays(
      [
        step({ nodeId: "loop_body", status: "succeeded", loopIndex: 0, startedAt: 1_000 }),
        step({ nodeId: "loop_body", status: "succeeded", loopIndex: 1, startedAt: 2_000 }),
      ],
      ["loop_body"],
      "succeeded",
    );
    expect(settled.get("loop_body")).toEqual({ kind: "succeeded" });
  });

  it("still overlays executed nodes missing from the graph (definition drift)", () => {
    const overlays = deriveNodeOverlays([step({ nodeId: "ghost", status: "failed" })], ["agent_1"], "failed");
    expect(overlays.get("ghost")).toEqual({ kind: "failed" });
    expect(overlays.get("agent_1")).toEqual({ kind: "skipped", reason: "unreached" });
  });
});

describe("deriveEdgeOverlays - condition routing", () => {
  const edges = [edge("e1", "cond_1", "agent_yes"), edge("e2", "cond_1", "agent_no")];

  it("takes only the edges the condition routed to", () => {
    const stepsByNode = groupExecutionsByNode([
      step({ nodeId: "cond_1", nodeType: "condition", routedTo: ["agent_yes"] }),
      step({ nodeId: "agent_yes", status: "succeeded" }),
    ]);
    const overlays = deriveEdgeOverlays(edges, stepsByNode, "succeeded");
    expect(overlays.get("e1")).toEqual({ taken: true, active: false });
    expect(overlays.get("e2")).toEqual({ taken: false, active: false });
  });

  it("does not take an untaken route whose target executed via another path", () => {
    const stepsByNode = groupExecutionsByNode([
      step({ nodeId: "cond_1", nodeType: "condition", routedTo: ["agent_yes"] }),
      step({ nodeId: "agent_yes" }),
      // agent_no also ran - reached through some other edge, not this condition.
      step({ nodeId: "agent_no" }),
    ]);
    const overlays = deriveEdgeOverlays(edges, stepsByNode, "succeeded");
    expect(overlays.get("e2")).toEqual({ taken: false, active: false });
  });

  it("takes both edges when loop iterations routed to different targets", () => {
    const stepsByNode = groupExecutionsByNode([
      step({ nodeId: "cond_1", nodeType: "condition", routedTo: ["agent_yes"], loopIndex: 0 }),
      step({ nodeId: "cond_1", nodeType: "condition", routedTo: ["agent_no"], loopIndex: 1 }),
      step({ nodeId: "agent_yes" }),
      step({ nodeId: "agent_no" }),
    ]);
    const overlays = deriveEdgeOverlays(edges, stepsByNode, "succeeded");
    expect(overlays.get("e1")?.taken).toBe(true);
    expect(overlays.get("e2")?.taken).toBe(true);
  });

  it("falls back to endpoint existence while a condition has no routing data yet (live SSE)", () => {
    const stepsByNode = groupExecutionsByNode([
      step({ nodeId: "cond_1", nodeType: "condition", routedTo: null, status: "succeeded" }),
      step({ nodeId: "agent_yes", status: "running" }),
    ]);
    const overlays = deriveEdgeOverlays(edges, stepsByNode, "running");
    expect(overlays.get("e1")).toEqual({ taken: true, active: true });
    expect(overlays.get("e2")).toEqual({ taken: false, active: false });
  });
});

describe("deriveEdgeOverlays - fallback and active", () => {
  const linear = [edge("e1", "trigger_1", "agent_1"), edge("e2", "agent_1", "agent_2")];

  it("takes an edge when both endpoints have executions", () => {
    const stepsByNode = groupExecutionsByNode([
      step({ nodeId: "trigger_1" }),
      step({ nodeId: "agent_1", status: "running" }),
    ]);
    const overlays = deriveEdgeOverlays(linear, stepsByNode, "running");
    expect(overlays.get("e1")).toEqual({ taken: true, active: true });
    expect(overlays.get("e2")).toEqual({ taken: false, active: false });
  });

  it("takes nothing when the source never executed", () => {
    const stepsByNode = groupExecutionsByNode([step({ nodeId: "agent_1" })]);
    const overlays = deriveEdgeOverlays(linear, stepsByNode, "running");
    expect(overlays.get("e1")).toEqual({ taken: false, active: false });
  });

  it("never animates an untaken edge even if its target is running", () => {
    const stepsByNode = groupExecutionsByNode([
      // agent_1 running but trigger_1 has no execution - e1 stays inert.
      step({ nodeId: "agent_1", status: "running" }),
    ]);
    const overlays = deriveEdgeOverlays(linear, stepsByNode, "running");
    expect(overlays.get("e1")).toEqual({ taken: false, active: false });
  });

  it("never animates in a terminal run, even over stale running rows", () => {
    const stepsByNode = groupExecutionsByNode([
      step({ nodeId: "trigger_1" }),
      step({ nodeId: "agent_1", status: "running" }),
    ]);
    const overlays = deriveEdgeOverlays(linear, stepsByNode, "cancelled");
    expect(overlays.get("e1")).toEqual({ taken: true, active: false });
  });
});

describe("deriveIterationBadges", () => {
  it("counts distinct loop iterations per node and omits non-loop nodes", () => {
    const stepsByNode = groupExecutionsByNode([
      step({ nodeId: "agent_1" }),
      step({ nodeId: "loop_body", loopIndex: 0 }),
      step({ nodeId: "loop_body", loopIndex: 0 }),
      step({ nodeId: "loop_body", loopIndex: 1 }),
      step({ nodeId: "loop_body", loopIndex: 2 }),
    ]);
    const badges = deriveIterationBadges(stepsByNode);
    expect(badges.get("loop_body")).toBe(3);
    expect(badges.has("agent_1")).toBe(false);
  });
});
