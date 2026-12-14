import { describe, expect, it } from "vitest";

import { bakeEdgePortSides, bestPortSides } from "~/components/workflow/canvas-layout";
import type { CanvasAgent, CanvasTrigger, WorkflowEdge } from "~/components/workflow/canvas-model";

function agent(id: string, x = 0, y = 0): CanvasAgent {
  return { id, x, y };
}
function trigger(id: string, x = 0, y = 0): CanvasTrigger {
  return { id, x, y, definitions: [] };
}
function edge(fromId: string, toId: string, fromKind: "trigger" | "agent" = "trigger", toKind: "agent" = "agent"): WorkflowEdge {
  return { id: `${fromId}->${toId}`, fromKind, fromId, toKind, toId };
}

describe("bestPortSides", () => {
  it("wires left-to-right for a node to the right", () => {
    expect(bestPortSides({ x: 0, y: 0 }, { x: 400, y: 0 })).toEqual({
      fromSide: "right",
      toSide: "left",
    });
  });

  it("wires top-to-bottom for a node below", () => {
    expect(bestPortSides({ x: 0, y: 0 }, { x: 0, y: 400 })).toEqual({
      fromSide: "bottom",
      toSide: "top",
    });
  });

  it("still leaves the right port for a node behind it (only right/bottom are outputs)", () => {
    const sides = bestPortSides({ x: 0, y: 0 }, { x: -400, y: 0 });
    expect(["right", "bottom"]).toContain(sides.fromSide);
    expect(["left", "top"]).toContain(sides.toSide);
  });
});

describe("bakeEdgePortSides", () => {
  it("freezes ports for the current positions", () => {
    const out = bakeEdgePortSides({
      triggers: [trigger("t1", 0, 0)],
      agents: [agent("a1", 0, 400)],
      humans: [],
      fileUploads: [],
      edges: [edge("t1", "a1")],
    });
    expect(out.edges[0]!.fromSide).toBe("bottom");
    expect(out.edges[0]!.toSide).toBe("top");
  });

  it("leaves an edge whose endpoints are missing untouched", () => {
    const orphan = edge("t1", "ghost");
    const out = bakeEdgePortSides({
      triggers: [trigger("t1", 0, 0)],
      agents: [],
      humans: [],
      fileUploads: [],
      edges: [orphan],
    });
    expect(out.edges[0]).toBe(orphan);
  });
});
