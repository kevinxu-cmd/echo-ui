import { describe, expect, it } from "vitest";

import type { WorkflowEdge } from "./canvas-model";
import {
  workflowEdgesWithWireCompleted,
  workflowPointInNodeRect,
  workflowWireCanComplete,
  workflowWireDropTarget,
  workflowWouldEdgeCreateCycle,
  type WireFrom,
  type WireNodeRect,
} from "./canvas-wire";

function edge(
  fromKind: WorkflowEdge["fromKind"],
  fromId: string,
  toKind: WorkflowEdge["toKind"],
  toId: string,
): WorkflowEdge {
  return { id: `${fromId}->${toId}`, fromKind, fromId, toKind, toId };
}

function rect(
  kind: WireNodeRect["kind"],
  id: string,
  x: number,
  y: number,
  w = 220,
  h = 100,
): WireNodeRect {
  return { kind, id, x, y, w, h };
}

// Trigger T at origin, agent A to its right, agent B below A.
const T = rect("trigger", "T", 0, 0);
const A = rect("agent", "A", 400, 0);
const B = rect("agent", "B", 400, 300);
const NODES = [T, A, B];

const downstreamFromT: WireFrom = {
  mode: "downstream",
  fromKind: "trigger",
  fromId: "T",
  fromSide: "right",
};
const upstreamFromA: WireFrom = { mode: "upstream", toKind: "agent", toId: "A", toSide: "left" };

describe("workflowPointInNodeRect", () => {
  it("contains points inside the rect and within the slack band", () => {
    expect(workflowPointInNodeRect({ x: 400, y: 0 }, A, 0)).toBe(true);
    expect(workflowPointInNodeRect({ x: 400, y: -50 }, A, 0)).toBe(true);
    expect(workflowPointInNodeRect({ x: 400, y: -60 }, A, 0)).toBe(false);
    expect(workflowPointInNodeRect({ x: 400, y: -60 }, A, 16)).toBe(true);
  });
});

describe("workflowWouldEdgeCreateCycle", () => {
  it("detects a cycle through an existing path back to the source", () => {
    const edges = [edge("agent", "A", "agent", "B")];
    expect(workflowWouldEdgeCreateCycle(edges, "agent", "B", "agent", "A")).toBe(true);
    expect(workflowWouldEdgeCreateCycle(edges, "agent", "A", "agent", "B")).toBe(false);
    expect(workflowWouldEdgeCreateCycle([], "agent", "B", "agent", "A")).toBe(false);
  });
});

describe("workflowWireCanComplete", () => {
  it("rejects self, duplicate, and cycle-creating targets", () => {
    expect(workflowWireCanComplete([], downstreamFromT, { kind: "trigger", id: "T" })).toBe(false);
    expect(
      workflowWireCanComplete(
        [edge("trigger", "T", "agent", "A")],
        downstreamFromT,
        { kind: "agent", id: "A" },
      ),
    ).toBe(false);
    const cycleEdges = [edge("trigger", "T", "agent", "A"), edge("agent", "A", "agent", "B")];
    const fromB: WireFrom = { mode: "downstream", fromKind: "agent", fromId: "B", fromSide: "right" };
    expect(workflowWireCanComplete(cycleEdges, fromB, { kind: "agent", id: "A" })).toBe(false);
    expect(workflowWireCanComplete([], downstreamFromT, { kind: "agent", id: "A" })).toBe(true);
  });

  it("orients validity by wire mode — upstream wires point target → wire node", () => {
    const edges = [edge("trigger", "T", "agent", "A")];
    expect(workflowWireCanComplete(edges, upstreamFromA, { kind: "trigger", id: "T" })).toBe(false);
    expect(workflowWireCanComplete(edges, upstreamFromA, { kind: "agent", id: "B" })).toBe(true);
  });
});

describe("workflowWireDropTarget", () => {
  it("connects to the node under the cursor, picking the input side nearest the armed port", () => {
    expect(workflowWireDropTarget(downstreamFromT, { x: 400, y: 0 }, NODES, [])).toEqual({
      kind: "agent",
      id: "A",
      side: "left",
    });
  });

  it("snaps to an exact input port when the cursor is within the snap radius", () => {
    expect(workflowWireDropTarget(downstreamFromT, { x: 398, y: -46 }, NODES, [])).toEqual({
      kind: "agent",
      id: "A",
      side: "top",
    });
  });

  it("accepts drops within the slack band just outside the node", () => {
    expect(workflowWireDropTarget(downstreamFromT, { x: 400, y: -58 }, NODES, [])).toEqual({
      kind: "agent",
      id: "A",
      side: "top",
    });
  });

  it("returns null over empty canvas", () => {
    expect(workflowWireDropTarget(downstreamFromT, { x: 400, y: 180 }, NODES, [])).toBeNull();
  });

  it("never targets the wire's own node", () => {
    expect(workflowWireDropTarget(downstreamFromT, { x: 0, y: 0 }, NODES, [])).toBeNull();
  });

  it("picks an output side for upstream wires", () => {
    expect(workflowWireDropTarget(upstreamFromA, { x: 0, y: 0 }, NODES, [])).toEqual({
      kind: "trigger",
      id: "T",
      side: "right",
    });
  });

  it("returns null when the hovered node is not a valid completion", () => {
    const edges = [edge("trigger", "T", "agent", "A")];
    expect(workflowWireDropTarget(downstreamFromT, { x: 400, y: 0 }, NODES, edges)).toBeNull();
  });

  it("prefers the node whose center is nearest when nodes overlap", () => {
    const C = rect("agent", "C", 430, 10);
    const nodes = [...NODES, C];
    const hit = workflowWireDropTarget(downstreamFromT, { x: 420, y: 5 }, nodes, []);
    expect(hit?.id).toBe("C");
  });
});

describe("workflowEdgesWithWireCompleted", () => {
  it("appends an oriented edge for downstream wires", () => {
    const next = workflowEdgesWithWireCompleted([], downstreamFromT, {
      kind: "agent",
      id: "A",
      side: "left",
    }, "new-id");
    expect(next).toEqual([
      {
        id: "new-id",
        fromKind: "trigger",
        fromId: "T",
        toKind: "agent",
        toId: "A",
        fromSide: "right",
        toSide: "left",
      },
    ]);
  });

  it("appends target → wire-node for upstream wires", () => {
    const next = workflowEdgesWithWireCompleted([], upstreamFromA, {
      kind: "trigger",
      id: "T",
      side: "right",
    }, "new-id");
    expect(next).toEqual([
      {
        id: "new-id",
        fromKind: "trigger",
        fromId: "T",
        toKind: "agent",
        toId: "A",
        fromSide: "right",
        toSide: "left",
      },
    ]);
  });

  it("returns the same array when the completion is invalid", () => {
    const edges = [edge("trigger", "T", "agent", "A")];
    const next = workflowEdgesWithWireCompleted(edges, downstreamFromT, {
      kind: "agent",
      id: "A",
      side: "left",
    }, "new-id");
    expect(next).toBe(edges);
  });
});
