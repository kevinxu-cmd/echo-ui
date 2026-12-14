import { describe, expect, it } from "vitest";
import { workflowCollectCanvasTestRunNodes } from "~/components/workflow/canvas";
import type { WorkflowEdge } from "~/components/workflow/canvas-model";

describe("workflowCollectCanvasTestRunNodes", () => {
  it("includes a terminal human downstream of the last agent", () => {
    const edges: WorkflowEdge[] = [
      { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" },
      { id: "e2", fromKind: "agent", fromId: "a1", toKind: "human", toId: "h1" },
    ];
    const out = workflowCollectCanvasTestRunNodes(edges, ["a1"]);
    expect(out.triggerIds).toEqual(["t1"]);
    expect(out.agentIds).toEqual(["a1"]);
    expect(out.humanIds).toEqual(["h1"]);
  });

  it("includes a human between two agents so the run can pause mid-graph", () => {
    const edges: WorkflowEdge[] = [
      { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" },
      { id: "e2", fromKind: "agent", fromId: "a1", toKind: "human", toId: "h1" },
      { id: "e3", fromKind: "human", fromId: "h1", toKind: "agent", toId: "a2" },
    ];
    const out = workflowCollectCanvasTestRunNodes(edges, ["a1", "a2"]);
    expect(out.agentIds.sort()).toEqual(["a1", "a2"]);
    expect(out.humanIds).toEqual(["h1"]);
    expect(out.triggerIds).toEqual(["t1"]);
  });
});
