import { describe, expect, it } from "vitest";

import { groupExecutionsByNode } from "~/lib/workflow-executions";
import type { RunStepDetail } from "~/lib/workflows.mappers";

function step(overrides: Partial<RunStepDetail> & Pick<RunStepDetail, "id" | "nodeId">): RunStepDetail {
  return {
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

describe("groupExecutionsByNode", () => {
  it("groups steps per node, keeping first-seen node order", () => {
    const grouped = groupExecutionsByNode([
      step({ id: "s1", nodeId: "trigger_1" }),
      step({ id: "s2", nodeId: "agent_1" }),
      step({ id: "s3", nodeId: "agent_1", loopIndex: 1 }),
    ]);
    expect(Array.from(grouped.keys())).toEqual(["trigger_1", "agent_1"]);
    expect(grouped.get("agent_1")?.map((s) => s.id)).toEqual(["s2", "s3"]);
  });

  it.each([
    ["startedAt ascending, unstarted last", [step({ id: "later", nodeId: "n", startedAt: 2_000 }), step({ id: "unstarted", nodeId: "n" }), step({ id: "earlier", nodeId: "n", startedAt: 1_000 })], ["earlier", "later", "unstarted"]],
    ["startedAt tie by loopIndex", [step({ id: "i2", nodeId: "n", startedAt: 1_000, loopIndex: 2 }), step({ id: "i0", nodeId: "n", startedAt: 1_000, loopIndex: 0 }), step({ id: "i1", nodeId: "n", startedAt: 1_000, loopIndex: 1 })], ["i0", "i1", "i2"]],
    ["pre-start rows by loopIndex", [step({ id: "i1", nodeId: "n", loopIndex: 1, status: "pending" }), step({ id: "i0", nodeId: "n", loopIndex: 0, status: "pending" })], ["i0", "i1"]],
    ["null loopIndex before iteration 0", [step({ id: "iteration0", nodeId: "n", startedAt: 1_000, loopIndex: 0 }), step({ id: "container", nodeId: "n", startedAt: 1_000 })], ["container", "iteration0"]],
    ["full ties keep input order", [step({ id: "first", nodeId: "n" }), step({ id: "second", nodeId: "n" })], ["first", "second"]],
  ])("orders executions: %s", (_name, steps, expected) => {
    expect(groupExecutionsByNode(steps).get("n")?.map((s) => s.id)).toEqual(expected);
  });
});
