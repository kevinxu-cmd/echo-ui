/**
 * Run mode normalizes node spacing instead of drawing the stored positions.
 *
 * The reported bug: expanded run node cards overlapped. Placement and drag
 * collision only ever guarantee separation at the COLLAPSED node size (220x100),
 * so a diagonally-placed pair can sit closer than a node is wide and still look
 * clear purely because of the vertical offset. Expanding grows the card several
 * times over, the vertical gap that was saving them closes, and they collide.
 *
 * The coordinates below are the real ones read off the reported workflow.
 *
 * Note the split. jsdom lays nothing out, so a rendered card always reports the
 * fallback 220x100 - at which the STORED positions are already disjoint, because
 * that is precisely the bug. The expanded geometry is therefore proven against
 * `compactLayout` directly, and the rendered test proves only that Run mode
 * actually routes its positions through it.
 */

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WorkflowGraphView } from "./canvas";
import { compactLayout, COMPACT_LINKED_GAP } from "./canvas-compact";
import type { CanvasAgent, CanvasGraph, CanvasTrigger } from "./canvas-model";

/** Straight from the draft's `_layout`: the pair that overlapped when expanded. */
const TRIGGER = { id: "t1", x: 20_000, y: 20_000, definitions: [] };
const AGENT = { id: "a1", x: 20_144.3, y: 20_118.7 };

const GRAPH: CanvasGraph = {
  triggers: [TRIGGER as unknown as CanvasTrigger],
  agents: [AGENT as unknown as CanvasAgent],
  humans: [],
  edges: [{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" }],
};

/** Fallback node box a card reports until it has been measured. */
const NODE_W = 220;
const NODE_H = 100;

/** Do two same-sized node boxes, centred on these points, overlap? */
function boxesOverlap(
  a: { x: number; y: number },
  b: { x: number; y: number },
  size: { w: number; h: number },
) {
  return Math.abs(a.x - b.x) < size.w && Math.abs(a.y - b.y) < size.h;
}

describe("compactLayout at expanded run-card sizes", () => {
  // Heights taken from the reported screenshot: a short trigger card and an
  // agent card blown open by its payload.
  const EXPANDED = { w: 220, h: 640 };

  it("compacting against the expanded size makes them disjoint", () => {
    const out = compactLayout(
      GRAPH.triggers,
      GRAPH.agents,
      [],
      [],
      GRAPH.edges,
      () => EXPANDED,
    );
    const t = out.triggers[0];
    const a = out.agents[0];
    expect(boxesOverlap(t, a, EXPANDED)).toBe(false);
    // Cleared on the horizontal axis, which is what holds however tall a card
    // grows - the vertical axis cannot be relied on for expanding content.
    expect(Math.abs(t.x - a.x)).toBeGreaterThanOrEqual(EXPANDED.w);
  });
});

function renderGraph(compactSpacing: boolean) {
  return render(
    <WorkflowGraphView
      triggers={GRAPH.triggers}
      agents={GRAPH.agents}
      humans={[]}
      edges={GRAPH.edges}
      compactSpacing={compactSpacing}
    />,
  );
}

/** World position of each node, read off the inline placement styles. */
function positions(container: HTMLElement) {
  const found = [...container.querySelectorAll<HTMLElement>("[style*='left']")]
    .map((el) => ({ x: Number.parseFloat(el.style.left), y: Number.parseFloat(el.style.top) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  return { trigger: found[0], agent: found[1] };
}

describe("Run mode routes its positions through compaction", () => {
  it("normalizes the spacing with compactSpacing", () => {
    const { trigger, agent } = positions(renderGraph(true).container);
    // Something moved - the stored pair sits 144.3 apart on x, closer than a
    // node is wide, and compaction will not leave that alone.
    expect({ x: trigger.x, y: trigger.y }).not.toEqual({ x: TRIGGER.x, y: TRIGGER.y });
    const gap = Math.max(
      Math.abs(trigger.x - agent.x) - NODE_W,
      Math.abs(trigger.y - agent.y) - NODE_H,
    );
    // Clear by roughly the wired-pair gap on the axis compaction chose.
    expect(gap).toBeGreaterThan(COMPACT_LINKED_GAP - 2);
    expect(boxesOverlap(trigger, agent, { w: NODE_W, h: NODE_H })).toBe(false);
  });
});
