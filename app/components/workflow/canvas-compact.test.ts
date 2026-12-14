import { describe, expect, it } from "vitest";

import {
  compactLayout,
  compactTweenEase,
  layoutsMatch,
  nodePositionsMatch,
  nodePositionsSignature,
  tweenLayout,
  tweenNodePositions,
  COMPACT_LINKED_GAP,
  COMPACT_SIBLING_GAP,
  COMPACT_UNLINKED_GAP,
} from "~/components/workflow/canvas-compact";
import type {
  CanvasAgent,
  CanvasNodeKind,
  CanvasTrigger,
  WorkflowEdge,
} from "~/components/workflow/canvas-model";

const NODE_W = 220;
const NODE_H = 100;
/** Fixtures sit near the world center, where real canvases live (`AUTO_LAYOUT_ORIGIN`). */
const ORIGIN = 20_000;

function agent(id: string, x: number, y: number): CanvasAgent {
  return { id, x: ORIGIN + x, y: ORIGIN + y };
}
function trigger(id: string, x: number, y: number): CanvasTrigger {
  return { id, x: ORIGIN + x, y: ORIGIN + y, definitions: [] };
}
function edge(
  fromId: string,
  toId: string,
  fromKind: CanvasNodeKind = "agent",
  toKind: CanvasNodeKind = "agent",
): WorkflowEdge {
  return { id: `${fromId}->${toId}`, fromKind, fromId, toKind, toId };
}

type Positioned = { id: string; x: number; y: number };

function at(nodes: Positioned[], id: string): Positioned {
  const found = nodes.find((n) => n.id === id);
  if (!found) throw new Error(`no node ${id}`);
  return found;
}

/** Empty space between two node boxes, along whichever axis separates them. */
function clearance(a: Positioned, b: Positioned): number {
  return Math.max(Math.abs(a.x - b.x) - NODE_W, Math.abs(a.y - b.y) - NODE_H);
}

describe("compactLayout", () => {
  it("leaves a graph with fewer than two nodes alone", () => {
    expect(compactLayout([], [], [], [], [])).toEqual({
      triggers: [],
      agents: [],
      humans: [],
      fileUploads: [],
      edges: [],
    });
    const solo = compactLayout([], [agent("a1", 900, 900)], [], [], []);
    expect(at(solo.agents, "a1")).toMatchObject({ x: ORIGIN + 900, y: ORIGIN + 900 });
  });

  it("reels a wired node back in to the linked gap", () => {
    const out = compactLayout([], [agent("a1", 0, 0), agent("a2", 2400, 0)], [], [], [edge("a1", "a2")]);
    expect(clearance(at(out.agents, "a1"), at(out.agents, "a2"))).toBeCloseTo(COMPACT_LINKED_GAP, 0);
  });

  it("keeps a wired pair closer than an unwired pair from the same start", () => {
    const start = () => [agent("a1", 0, 0), agent("a2", 250, 0)];
    const wired = compactLayout([], start(), [], [], [edge("a1", "a2")]);
    const loose = compactLayout([], start(), [], [], []);

    const wiredGap = clearance(at(wired.agents, "a1"), at(wired.agents, "a2"));
    const looseGap = clearance(at(loose.agents, "a1"), at(loose.agents, "a2"));
    expect(wiredGap).toBeCloseTo(COMPACT_LINKED_GAP, 0);
    expect(looseGap).toBeCloseTo(COMPACT_UNLINKED_GAP, 0);
    expect(wiredGap).toBeLessThan(looseGap);
  });

  it("spaces fan-out siblings at the two-hop gap, between linked and unrelated", () => {
    const out = compactLayout(
      [],
      [agent("a1", 0, 0), agent("b", 400, -60), agent("c", 400, 60)],
      [],
      [],
      [edge("a1", "b"), edge("a1", "c")],
    );
    const gap = clearance(at(out.agents, "b"), at(out.agents, "c"));
    expect(gap).toBeCloseTo(COMPACT_SIBLING_GAP, 0);
    expect(gap).toBeGreaterThan(COMPACT_LINKED_GAP);
    expect(gap).toBeLessThan(COMPACT_UNLINKED_GAP);
  });

  it("never leaves two nodes overlapping, even stacked on the same point", () => {
    const out = compactLayout([], [agent("a1", 500, 500), agent("a2", 500, 500)], [], [], []);
    expect(clearance(at(out.agents, "a1"), at(out.agents, "a2"))).toBeGreaterThanOrEqual(
      COMPACT_UNLINKED_GAP - 1,
    );
  });

  it("keeps the arrangement: downstream nodes stay downstream", () => {
    const out = compactLayout(
      [trigger("t1", 0, 0)],
      [agent("a1", 900, 40), agent("a2", 1800, -40)],
      [],
      [],
      [edge("t1", "a1", "trigger"), edge("a1", "a2")],
    );
    expect(at(out.triggers, "t1").x).toBeLessThan(at(out.agents, "a1").x);
    expect(at(out.agents, "a1").x).toBeLessThan(at(out.agents, "a2").x);
  });

  it("straightens a wire that was almost in line", () => {
    const out = compactLayout([], [agent("a1", 0, 0), agent("a2", 600, 24)], [], [], [edge("a1", "a2")]);
    expect(Math.abs(at(out.agents, "a1").y - at(out.agents, "a2").y)).toBeLessThanOrEqual(1);
  });

  it("leaves a deliberate vertical spread alone", () => {
    // 130px apart is outside the straighten tolerance — a stacked fan stays stacked.
    const out = compactLayout(
      [],
      [agent("a1", 0, 0), agent("b", 400, -130), agent("c", 400, 130)],
      [],
      [],
      [edge("a1", "b"), edge("a1", "c")],
    );
    expect(at(out.agents, "b").y).toBeLessThan(at(out.agents, "a1").y);
    expect(at(out.agents, "c").y).toBeGreaterThan(at(out.agents, "a1").y);
  });

  it("holds the centroid so the canvas does not slide under the camera", () => {
    const nodes = [agent("a1", 0, 0), agent("a2", 2400, 600), agent("a3", 1200, -900)];
    const out = compactLayout([], nodes, [], [], [edge("a1", "a2"), edge("a2", "a3")]);
    const mean = (list: Positioned[], axis: "x" | "y") =>
      list.reduce((sum, n) => sum + n[axis], 0) / list.length;
    expect(mean(out.agents, "x")).toBeCloseTo(mean(nodes, "x"), 0);
    expect(mean(out.agents, "y")).toBeCloseTo(mean(nodes, "y"), 0);
  });

  it("is a no-op the second time — pressing Compact twice changes nothing", () => {
    const once = compactLayout(
      [trigger("t1", 0, 0)],
      [agent("a1", 900, 120), agent("a2", 1500, -260), agent("a3", 1500, 380)],
      [],
      [],
      [edge("t1", "a1", "trigger"), edge("a1", "a2"), edge("a1", "a3")],
    );
    const twice = compactLayout(once.triggers, once.agents, once.humans, [], once.edges);
    expect(layoutsMatch(once, twice)).toBe(true);
  });

  it("leaves no pair inside its clearance, however tangled the start", () => {
    // A deliberately cramped graph: a chain, a fan, and two unrelated strays
    // all piled into the same patch of canvas.
    const agents = [
      agent("chain1", 0, 0),
      agent("chain2", 60, 20),
      agent("fanA", 120, -40),
      agent("fanB", 130, 30),
      agent("stray1", 40, 60),
      agent("stray2", 45, 65),
    ];
    const out = compactLayout(
      [trigger("t1", -40, 10)],
      agents,
      [],
      [],
      [
        edge("t1", "chain1", "trigger"),
        edge("chain1", "chain2"),
        edge("chain2", "fanA"),
        edge("chain2", "fanB"),
      ],
    );

    const placed: Positioned[] = [...out.triggers, ...out.agents];
    const wired = new Set(["t1|chain1", "chain1|chain2", "chain2|fanA", "chain2|fanB"]);
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]!;
        const b = placed[j]!;
        const pairIsWired = wired.has(`${a.id}|${b.id}`) || wired.has(`${b.id}|${a.id}`);
        // Everything clears the linked gap; nothing overlaps, whatever its tier.
        expect(clearance(a, b)).toBeGreaterThanOrEqual(COMPACT_LINKED_GAP - 1);
        if (!pairIsWired) {
          expect(clearance(a, b)).toBeGreaterThan(COMPACT_LINKED_GAP);
        }
      }
    }
  });

  it("is deterministic", () => {
    const run = () =>
      compactLayout(
        [trigger("t1", 10, 20)],
        [agent("a1", 700, 30), agent("a2", 700, 40)],
        [],
        [],
        [edge("t1", "a1", "trigger"), edge("t1", "a2", "trigger")],
      );
    expect(run()).toEqual(run());
  });

  it("respects measured node sizes", () => {
    const tall = compactLayout(
      [],
      [agent("a1", 0, 0), agent("a2", 0, 900)],
      [],
      [],
      [edge("a1", "a2")],
      () => ({ w: 220, h: 400 }),
    );
    const dy = Math.abs(at(tall.agents, "a1").y - at(tall.agents, "a2").y);
    expect(dy).toBeCloseTo(400 + COMPACT_LINKED_GAP, 0);
  });

  it("re-bakes edge ports for the compacted positions", () => {
    const out = compactLayout(
      [],
      [agent("a1", 0, 0), agent("a2", 0, 900)],
      [],
      [],
      [edge("a1", "a2")],
    );
    expect(out.edges[0]).toMatchObject({ fromSide: "bottom", toSide: "top" });
  });

  it("ignores edges pointing at nodes that are not on the canvas", () => {
    const out = compactLayout(
      [],
      [agent("a1", 0, 0), agent("a2", 2400, 0)],
      [],
      [],
      [edge("a1", "ghost"), edge("a1", "a2")],
    );
    expect(clearance(at(out.agents, "a1"), at(out.agents, "a2"))).toBeCloseTo(COMPACT_LINKED_GAP, 0);
  });
});

describe("layoutsMatch", () => {
  const base = () => ({
    triggers: [trigger("t1", 0, 0)],
    agents: [agent("a1", 400, 0)],
    humans: [],
    fileUploads: [],
    edges: [{ ...edge("t1", "a1", "trigger"), fromSide: "right" as const, toSide: "left" as const }],
  });

  it("matches an identical layout", () => {
    expect(layoutsMatch(base(), base())).toBe(true);
  });

  it("notices a moved node", () => {
    const moved = { ...base(), agents: [agent("a1", 401, 0)] };
    expect(layoutsMatch(base(), moved)).toBe(false);
  });

  it("notices a re-baked port", () => {
    const rebaked = {
      ...base(),
      edges: [{ ...base().edges[0]!, fromSide: "bottom" as const, toSide: "top" as const }],
    };
    expect(layoutsMatch(base(), rebaked)).toBe(false);
  });
});

describe("nodePositionsMatch", () => {
  const positions = () => ({
    triggers: [trigger("t1", 0, 0)],
    agents: [agent("a1", 400, 0)],
    humans: [],
    fileUploads: [],
  });

  it("matches an untouched graph", () => {
    expect(nodePositionsMatch(positions(), positions())).toBe(true);
  });

  it("notices a node dragged mid-glide", () => {
    expect(nodePositionsMatch(positions(), { ...positions(), agents: [agent("a1", 402, 0)] })).toBe(
      false,
    );
  });

  it("notices a node added or removed mid-glide", () => {
    const plusOne = { ...positions(), agents: [agent("a1", 400, 0), agent("a2", 900, 0)] };
    expect(nodePositionsMatch(positions(), plusOne)).toBe(false);
  });
});

describe("nodePositionsSignature", () => {
  const positions = () => ({
    triggers: [trigger("t1", 0, 0)],
    agents: [agent("a1", 400, 0)],
    humans: [],
    fileUploads: [],
  });

  it("agrees with nodePositionsMatch on identical graphs", () => {
    expect(nodePositionsSignature(positions())).toBe(nodePositionsSignature(positions()));
  });

  it("separates a moved node, so the glide still sees an outside edit", () => {
    const moved = { ...positions(), agents: [agent("a1", 402, 0)] };
    expect(nodePositionsSignature(moved)).not.toBe(nodePositionsSignature(positions()));
  });

  it("separates a node added mid-glide", () => {
    const plusOne = { ...positions(), agents: [agent("a1", 400, 0), agent("a2", 900, 0)] };
    expect(nodePositionsSignature(plusOne)).not.toBe(nodePositionsSignature(positions()));
  });

  it("does not confuse a trigger with an agent at the same spot", () => {
    const asTrigger = { triggers: [trigger("n", 5, 5)], agents: [], humans: [], fileUploads: [] };
    const asAgent = { triggers: [], agents: [agent("n", 5, 5)], humans: [], fileUploads: [] };
    expect(nodePositionsSignature(asTrigger)).not.toBe(nodePositionsSignature(asAgent));
  });
});

describe("tweening", () => {
  it("starts at the original positions and lands exactly on the target", () => {
    const from = [agent("a1", 0, 0)];
    const to = [agent("a1", 100, 200)];
    expect(tweenNodePositions(from, to, 0)).toMatchObject([{ x: ORIGIN, y: ORIGIN }]);
    expect(tweenNodePositions(from, to, 0.5)).toMatchObject([{ x: ORIGIN + 50, y: ORIGIN + 100 }]);
    expect(tweenNodePositions(from, to, 1)).toBe(to);
  });

  it("passes through nodes that have no start position (added mid-glide)", () => {
    const out = tweenNodePositions([agent("a1", 0, 0)], [agent("a1", 100, 0), agent("a2", 9, 9)], 0.5);
    expect(at(out, "a2")).toMatchObject({ x: ORIGIN + 9, y: ORIGIN + 9 });
  });

  it("tweens the whole graph and takes edges from the target", () => {
    const from = {
      triggers: [trigger("t1", 0, 0)],
      agents: [agent("a1", 0, 400)],
      humans: [],
      fileUploads: [],
      edges: [edge("t1", "a1", "trigger")],
    };
    const to = {
      ...from,
      agents: [agent("a1", 0, 200)],
      edges: [{ ...edge("t1", "a1", "trigger"), fromSide: "bottom" as const, toSide: "top" as const }],
    };
    const mid = tweenLayout(from, to, 0.5);
    expect(at(mid.agents, "a1").y).toBe(ORIGIN + 300);
    expect(mid.edges[0]!.fromSide).toBe("bottom");
    expect(tweenLayout(from, to, 1)).toBe(to);
  });

  it("eases out and clamps outside 0..1", () => {
    expect(compactTweenEase(0)).toBe(0);
    expect(compactTweenEase(1)).toBe(1);
    expect(compactTweenEase(1.4)).toBe(1);
    expect(compactTweenEase(-2)).toBe(0);
    expect(compactTweenEase(0.5)).toBeGreaterThan(0.5);
  });
});
