import { describe, expect, it } from "vitest";

import {
  layoutGraphThumbnail,
  type WorkflowGraphShape,
} from "./workflow-graph-thumbnail-layout";

function shape(types: string[], edges: number[][]): WorkflowGraphShape {
  return { nodes: types.map((type) => ({ type })), edges };
}

/** trigger -> agent -> agent */
const LINEAR = shape(["trigger", "agent", "agent"], [
  [0, 1],
  [1, 2],
]);

/** trigger fans out to two agents that join on a third. */
const DIAMOND = shape(["trigger", "agent", "agent", "agent"], [
  [0, 1],
  [0, 2],
  [1, 3],
  [2, 3],
]);

describe("layoutGraphThumbnail", () => {
  it("returns an empty layout for nothing to draw", () => {
    expect(layoutGraphThumbnail(null)).toEqual({ nodes: [], edges: [], columns: 0, rows: 0 });
    expect(layoutGraphThumbnail(undefined)).toEqual({ nodes: [], edges: [], columns: 0, rows: 0 });
    expect(layoutGraphThumbnail(shape([], []))).toEqual({
      nodes: [],
      edges: [],
      columns: 0,
      rows: 0,
    });
  });

  it("centers a lone node instead of pinning it to a corner", () => {
    const layout = layoutGraphThumbnail(shape(["trigger"], []));
    expect(layout.nodes).toEqual([{ index: 0, type: "trigger", x: 0.5, y: 0.5 }]);
    expect(layout.columns).toBe(1);
    expect(layout.rows).toBe(1);
  });

  it("spreads a linear chain across one row", () => {
    const layout = layoutGraphThumbnail(LINEAR);
    expect(layout.columns).toBe(3);
    expect(layout.rows).toBe(1);
    expect(layout.nodes.map((n) => n.x)).toEqual([0, 0.5, 1]);
    expect(layout.nodes.every((n) => n.y === 0.5)).toBe(true);
  });

  it("keeps source order in the returned nodes so callers can index into it", () => {
    const layout = layoutGraphThumbnail(DIAMOND);
    expect(layout.nodes.map((n) => n.index)).toEqual([0, 1, 2, 3]);
    expect(layout.nodes.map((n) => n.type)).toEqual(["trigger", "agent", "agent", "agent"]);
  });

  it("layers a diamond so the join sits after both branches", () => {
    const layout = layoutGraphThumbnail(DIAMOND);
    expect(layout.columns).toBe(3);
    expect(layout.rows).toBe(2);
    const [trigger, a, b, join] = layout.nodes;
    expect(trigger.x).toBe(0);
    expect(a.x).toBe(0.5);
    expect(b.x).toBe(0.5);
    expect(join.x).toBe(1);
    // The two parallel branches separate vertically; the ends stay centered.
    expect(a.y).not.toBe(b.y);
    expect(trigger.y).toBe(0.5);
    expect(join.y).toBe(0.5);
  });

  it("takes the longest path so a late join is not pulled forward", () => {
    // 0 -> 1 -> 2 -> 3 and 0 -> 3: node 3 belongs after node 2, not beside it.
    const layout = layoutGraphThumbnail(
      shape(["trigger", "agent", "agent", "agent"], [
        [0, 1],
        [1, 2],
        [2, 3],
        [0, 3],
      ]),
    );
    expect(layout.columns).toBe(4);
    expect(layout.nodes[3].x).toBe(1);
  });

  it("gives a wider layer a tighter band than the widest one", () => {
    // Widest layer is 3; the 2-wide layer is centered at the same pitch
    // rather than stretched to the full height.
    const layout = layoutGraphThumbnail(
      shape(["trigger", "agent", "agent", "agent", "agent", "agent"], [
        [0, 1],
        [0, 2],
        [0, 3],
        [1, 4],
        [2, 5],
      ]),
    );
    expect(layout.rows).toBe(3);
    const pitch = 0.5;
    const wide = layout.nodes.filter((n) => n.x === 0.5).map((n) => n.y);
    expect(wide).toEqual([0, pitch, 1]);
    const narrow = layout.nodes.filter((n) => n.x === 1).map((n) => n.y);
    expect(narrow).toEqual([0.5 - pitch / 2, 0.5 + pitch / 2]);
  });

  it("orders a layer by its parents so edges do not cross needlessly", () => {
    // Parents are declared bottom-first; children must follow their parents'
    // rows rather than their own source order.
    const layout = layoutGraphThumbnail(
      shape(["trigger", "agent", "agent", "agent", "agent"], [
        [0, 1],
        [0, 2],
        [2, 3],
        [1, 4],
      ]),
    );
    const rowOf = new Map(layout.nodes.map((n) => [n.index, n.y]));
    // Child 4 hangs off parent 1, child 3 off parent 2; the pairs stay aligned.
    expect(rowOf.get(4)).toBe(rowOf.get(1));
    expect(rowOf.get(3)).toBe(rowOf.get(2));
  });

  it("drops edges that point outside the node list", () => {
    const layout = layoutGraphThumbnail(
      shape(["trigger", "agent"], [
        [0, 1],
        [0, 9],
        [-1, 1],
        [0, 0],
      ]),
    );
    expect(layout.edges).toEqual([{ from: 0, to: 1 }]);
  });

  it("drops duplicate and non-integer edges", () => {
    const layout = layoutGraphThumbnail(
      shape(["trigger", "agent"], [
        [0, 1],
        [0, 1],
        [0.5, 1],
      ]),
    );
    expect(layout.edges).toEqual([{ from: 0, to: 1 }]);
  });

  it("terminates on a cycle instead of hanging the library", () => {
    // A loop sub-graph is the realistic way one arrives. Every node must still
    // be placed exactly once.
    const layout = layoutGraphThumbnail(
      shape(["agent", "agent", "agent"], [
        [0, 1],
        [1, 2],
        [2, 0],
      ]),
    );
    expect(layout.nodes).toHaveLength(3);
    expect(new Set(layout.nodes.map((n) => n.index)).size).toBe(3);
    expect(layout.nodes.every((n) => n.x >= 0 && n.x <= 1)).toBe(true);
    expect(layout.nodes.every((n) => n.y >= 0 && n.y <= 1)).toBe(true);
  });

  it("places disconnected nodes without dropping them", () => {
    const layout = layoutGraphThumbnail(shape(["trigger", "agent", "agent"], [[0, 1]]));
    expect(layout.nodes).toHaveLength(3);
    // The orphan has no parent, so it starts in the first column.
    expect(layout.nodes[2].x).toBe(0);
  });
});
