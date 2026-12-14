import { describe, expect, it } from "vitest";

import type { DefinitionNode } from "~/lib/workflow-view";
import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";

import {
  buildRunPreview,
  buildRunPreviewGraph,
  edgeTravelled,
  focusStepOf,
  previewIsCurrent,
  previewNodeStatus,
} from "./run-preview-core";

function node(id: string, type: string, to: string[] = []): DefinitionNode {
  return { id, type, edges: to.map((target) => ({ to: target })), on_error_edge: null };
}

function step(nodeId: string, status: RunStepDetail["status"], extra: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: `step-${nodeId}-${status}`,
    nodeId,
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status,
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
    ...extra,
  };
}

// trigger -> read -> (compare | cutoffs) -> approve -> send
const NODES = [
  node("t", "trigger", ["read"]),
  node("read", "agent", ["compare", "cutoffs"]),
  node("compare", "agent", ["approve"]),
  node("cutoffs", "agent", ["approve"]),
  node("approve", "checkpoint", ["send"]),
  node("send", "agent"),
];
const labelFor = (n: DefinitionNode) => n.id;

describe("previewNodeStatus", () => {
  it.each([
    ["succeeded", "done"],
    ["waiting", "waiting"],
    ["failed", "failed"],
    ["rejected", "failed"],
    ["running", "running"],
    ["cancelled", "skipped"],
    ["pending", "pending"],
    [undefined, "pending"],
  ] as const)("%s -> %s", (status, expected) => {
    expect(previewNodeStatus(status)).toBe(expected);
  });
});

describe("buildRunPreviewGraph", () => {
  it("colours each node by its latest step and keeps the branches", () => {
    const graph = buildRunPreviewGraph(
      NODES,
      [
        step("t", "succeeded"),
        step("read", "succeeded", { agentName: "Booking reader" }),
        step("compare", "succeeded"),
        step("cutoffs", "succeeded"),
        step("approve", "waiting"),
      ],
      labelFor,
    )!;
    expect(graph.nodes.map((n) => n.status)).toEqual(["done", "done", "done", "done", "waiting", "pending"]);
    expect(graph.nodes[1].label).toBe("Booking reader");
    expect(graph.edges).toEqual([[0, 1], [1, 2], [1, 3], [2, 4], [3, 4], [4, 5]]);
    expect(edgeTravelled(graph, 3, 4)).toBe(true);
    expect(edgeTravelled(graph, 4, 5)).toBe(false);
  });

  it("takes the last loop iteration as the node's state", () => {
    const graph = buildRunPreviewGraph(
      [node("loop", "agent")],
      [step("loop", "succeeded"), step("loop", "failed")],
      labelFor,
    )!;
    expect(graph.nodes[0].status).toBe("failed");
  });

  it("draws nothing without a definition or steps", () => {
    expect(buildRunPreviewGraph([], [], labelFor)).toBeNull();
  });

  it("falls back to the run's own steps when it ran a version whose nodes are gone", () => {
    const graph = buildRunPreviewGraph(
      NODES,
      [step("t", "succeeded", { nodeType: "trigger" }), step("old-review", "failed", { agentName: "Old reviewer" })],
      labelFor,
    )!;
    expect(graph.nodes.map((n) => [n.label, n.status])).toEqual([
      ["Trigger", "done"],
      ["Old reviewer", "failed"],
    ]);
    expect(graph.edges).toEqual([[0, 1]]);
  });
});

describe("focusStepOf", () => {
  it("prefers the paused step over an older failure", () => {
    expect(focusStepOf([step("read", "failed"), step("approve", "waiting")])?.nodeId).toBe("approve");
  });
  it("falls back to the failed step", () => {
    expect(focusStepOf([step("read", "succeeded"), step("compare", "failed")])?.nodeId).toBe("compare");
  });
});

describe("buildRunPreview", () => {
  it("offers only finished, non-trigger steps for a re-run", () => {
    const run = {
      id: "r1",
      workflowId: "w1",
      workflowName: "Booking advice",
      runNumber: 42,
      status: "waiting",
      triggerType: "webhook",
      createdByName: "Org Admin",
      startedAt: 1,
      createdAt: 1,
      error: null,
      steps: [step("t", "succeeded"), step("read", "succeeded"), step("approve", "waiting")],
    } as unknown as RunDetail;
    const preview = buildRunPreview({ run, nodes: NODES, labelFor, payloadsVisible: true });
    expect(preview.focusLabel).toBe("approve");
    expect(preview.rerunCandidates.map((c) => c.nodeId)).toEqual(["read"]);
    // The waiting step is `step-approve-waiting`; a row paused elsewhere is stale.
    expect(previewIsCurrent(preview, "step-approve-waiting")).toBe(true);
    expect(previewIsCurrent(preview, "step-send-waiting")).toBe(false);
    expect(previewIsCurrent(preview, null)).toBe(true);
    expect(preview.reviewFiles).toEqual([]);
  });

  it("names the attachments of the email under review from earlier steps", () => {
    const email = { format: "email", status: "ready", to: ["mei@example.com"], cc: [], subject: "BC", body: "Hi", attachments: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"], notes: [] };
    const run = {
      id: "r1",
      workflowId: "w1",
      workflowName: "Booking advice",
      runNumber: 42,
      status: "waiting",
      triggerType: "webhook",
      createdByName: "Org Admin",
      startedAt: 1,
      createdAt: 1,
      error: null,
      steps: [
        step("read", "succeeded", { outputData: JSON.stringify({ file: { file_id: "11111111-1111-4111-8111-111111111111", filename: "bc.pdf" } }) }),
        step("approve", "waiting", { nodeType: "checkpoint", inputData: JSON.stringify(email) }),
      ],
    } as unknown as RunDetail;
    const preview = buildRunPreview({ run, nodes: NODES, labelFor, payloadsVisible: true });
    expect(preview.reviewFiles).toEqual([{ fileId: "11111111-1111-4111-8111-111111111111", filename: "bc.pdf" }]);
  });
});
