/**
 * "Compact" — spacing normalization for the workflow canvas.
 *
 * Deliberately *not* a re-layout: nodes keep the arrangement the user built and
 * only the distances between them change. Directly wired nodes are pulled in to
 * a tight gap, nodes two hops apart (fan-out siblings, the inputs of a join)
 * get a little more air, and unrelated nodes are held further apart — so on a
 * compacted canvas "close together" reads as "wired together".
 *
 * Every force moves both nodes of a pair by the same amount in opposite
 * directions, so the centroid of the graph is invariant: compacting tightens
 * the picture without sliding it out from under the camera. Nothing here is
 * random or order-dependent past convergence — the same graph always compacts
 * to the same result, which is what makes it safe to put behind one button and
 * a single undo entry.
 */

import { bakeEdgePortSides, type LayoutGraph } from "~/components/workflow/canvas-layout";
import { CANVAS_WORLD_PX } from "~/components/workflow/canvas-model";
import type {
  CanvasAgent,
  CanvasFileUpload,
  CanvasHuman,
  CanvasNodeKind,
  CanvasTrigger,
  WorkflowEdge,
} from "~/components/workflow/canvas-model";

export type CompactNodeSize = { w: number; h: number };
export type CompactSizeLookup = (kind: CanvasNodeKind, id: string) => CompactNodeSize;

/**
 * Clearance (px) between the boxes of two directly wired nodes. Must stay above
 * the drag-collision margin in `canvas.tsx`
 * (`WORKFLOW_NODE_PORT_OUTSET * 2 + WORKFLOW_NODE_COLLISION_GAP` = 24) so a
 * compacted graph never lands in a state the node drag would treat as overlapping.
 */
export const COMPACT_LINKED_GAP = 48;
/** Clearance between nodes two hops apart — fan-out siblings, the inputs of a join. */
export const COMPACT_SIBLING_GAP = 84;
/** Clearance between nodes with no relationship: 3+ hops away, or a separate component. */
export const COMPACT_UNLINKED_GAP = 140;

/** Keep in sync with `WORKFLOW_NODE_W` / `_H` in canvas.tsx (fallback until a node is measured). */
const DEFAULT_NODE_SIZE: CompactNodeSize = { w: 220, h: 100 };

/** Upper bound on relaxation passes; the loop exits early once the graph settles. */
const ITERATIONS = 300;
/** Fraction of the excess distance a wired pair gives up per pass. */
const PULL = 0.18;
/** Fraction of an overlap resolved per pass (split evenly between the two nodes). */
const SEPARATE = 0.5;
/** Passes of the closing separation-only settle, and how hard each one pushes. */
const SETTLE_PASSES = 200;
const SETTLE_SEPARATE = 0.6;
/** Fraction of the off-axis offset a near-aligned wired pair gives up per pass. */
const ALIGN_PULL = 0.12;
/** Off-axis offset (px) under which a wired pair is treated as "meant to be in line". */
const ALIGN_TOLERANCE = 60;
/** Largest single-node movement (px) in a pass that still counts as settled. */
const SETTLED_EPSILON = 0.05;
/**
 * Sub-pixel deadband. Positions are rounded on the way out, so without a little
 * slack a second press would find every pair a rounding error away from its
 * target and re-run the whole glide for nothing; with it, compacting an already
 * compacted graph is a true no-op.
 */
const SLACK = 1;
/** Keep compacted nodes this far inside the world bounds. */
const WORLD_MARGIN = 40;

/** Duration of the canvas glide into the compacted positions. Matches `--duration-slow` × 2. */
export const COMPACT_TWEEN_MS = 520;

type Body = {
  kind: CanvasNodeKind;
  id: string;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
};

/** Quintic ease-out — fast departure, long settle, same curve as the chat rail glide. */
export function compactTweenEase(t: number): number {
  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return 1 - Math.pow(1 - clamped, 5);
}

function halfSizeOf(
  kind: CanvasNodeKind,
  id: string,
  sizeOf?: CompactSizeLookup,
): { halfW: number; halfH: number } {
  const size = sizeOf?.(kind, id) ?? DEFAULT_NODE_SIZE;
  const w = size.w > 0 ? size.w : DEFAULT_NODE_SIZE.w;
  const h = size.h > 0 ? size.h : DEFAULT_NODE_SIZE.h;
  return { halfW: w / 2, halfH: h / 2 };
}

/**
 * Pairwise clearance targets keyed as `i * n + j`. Direct neighbours get the
 * tight gap, two-hop neighbours the sibling gap, everything else the wide one.
 */
function buildGapMatrix(bodies: Body[], adjacency: Set<number>[]): Float64Array {
  const n = bodies.length;
  const gaps = new Float64Array(n * n).fill(COMPACT_UNLINKED_GAP);
  for (let i = 0; i < n; i++) {
    for (const mid of adjacency[i]!) {
      for (const j of adjacency[mid]!) {
        if (j === i) continue;
        gaps[i * n + j] = COMPACT_SIBLING_GAP;
        gaps[j * n + i] = COMPACT_SIBLING_GAP;
      }
    }
  }
  // Direct links win over the two-hop tier (a node can be both).
  for (let i = 0; i < n; i++) {
    for (const j of adjacency[i]!) {
      gaps[i * n + j] = COMPACT_LINKED_GAP;
      gaps[j * n + i] = COMPACT_LINKED_GAP;
    }
  }
  return gaps;
}

/**
 * Push every pair that sits inside its clearance apart, along the axis of least
 * penetration — which is what lets stacked siblings stay stacked instead of
 * being shoved sideways out of their column. Returns the largest node movement.
 */
function separatePass(bodies: Body[], gaps: Float64Array, relax: number): number {
  const n = bodies.length;
  let maxMove = 0;
  for (let i = 0; i < n; i++) {
    const a = bodies[i]!;
    for (let j = i + 1; j < n; j++) {
      const b = bodies[j]!;
      const gap = gaps[i * n + j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const penX = a.halfW + b.halfW + gap - Math.abs(dx);
      const penY = a.halfH + b.halfH + gap - Math.abs(dy);
      if (penX <= SLACK || penY <= SLACK) continue;
      const move = (Math.min(penX, penY) * relax) / 2;
      if (penX <= penY) {
        // Coincident nodes have no direction to push along; index order breaks
        // the tie so the result stays deterministic.
        const dir = dx === 0 ? 1 : Math.sign(dx);
        a.x -= dir * move;
        b.x += dir * move;
      } else {
        const dir = dy === 0 ? 1 : Math.sign(dy);
        a.y -= dir * move;
        b.y += dir * move;
      }
      maxMove = Math.max(maxMove, move);
    }
  }
  return maxMove;
}

/**
 * Normalize the spacing of an existing arrangement. Returns a new graph with
 * compacted positions and edge ports re-baked for them.
 */
export function compactLayout(
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[],
  edges: WorkflowEdge[],
  sizeOf?: CompactSizeLookup,
): LayoutGraph {
  const bodies: Body[] = [
    ...triggers.map((t) => ({ kind: "trigger" as const, id: t.id, x: t.x, y: t.y, ...halfSizeOf("trigger", t.id, sizeOf) })),
    ...agents.map((a) => ({ kind: "agent" as const, id: a.id, x: a.x, y: a.y, ...halfSizeOf("agent", a.id, sizeOf) })),
    ...humans.map((h) => ({ kind: "human" as const, id: h.id, x: h.x, y: h.y, ...halfSizeOf("human", h.id, sizeOf) })),
    ...fileUploads.map((f) => ({ kind: "file_upload" as const, id: f.id, x: f.x, y: f.y, ...halfSizeOf("file_upload", f.id, sizeOf) })),
  ];
  const n = bodies.length;
  if (n < 2) {
    return bakeEdgePortSides({ triggers, agents, humans, fileUploads, edges });
  }

  const indexOf = new Map<string, number>();
  bodies.forEach((b, i) => indexOf.set(`${b.kind}:${b.id}`, i));

  const adjacency: Set<number>[] = bodies.map(() => new Set<number>());
  /** Unique undirected wired pairs — parallel edges must not pull twice as hard. */
  const linkedPairs: [number, number][] = [];
  for (const e of edges) {
    const i = indexOf.get(`${e.fromKind}:${e.fromId}`);
    const j = indexOf.get(`${e.toKind}:${e.toId}`);
    if (i == null || j == null || i === j) continue;
    if (adjacency[i]!.has(j)) continue;
    adjacency[i]!.add(j);
    adjacency[j]!.add(i);
    linkedPairs.push([i, j]);
  }

  const gaps = buildGapMatrix(bodies, adjacency);

  for (let pass = 0; pass < ITERATIONS; pass++) {
    let maxMove = 0;

    // 1. Wired pairs: close the excess distance, and flatten a wire that is
    //    already nearly axis-aligned (most of what makes the result read tidy).
    for (const [i, j] of linkedPairs) {
      const a = bodies[i]!;
      const b = bodies[j]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const needX = a.halfW + b.halfW + COMPACT_LINKED_GAP;
      const needY = a.halfH + b.halfH + COMPACT_LINKED_GAP;
      const spanX = Math.abs(dx) / needX;
      const spanY = Math.abs(dy) / needY;
      const span = Math.max(spanX, spanY);

      const need = spanX >= spanY ? needX : needY;
      if ((span - 1) * need > SLACK) {
        // Scaling the whole offset (not just one axis) keeps the direction the
        // user gave the wire; it just gets shorter.
        const shrink = (1 - 1 / span) * PULL;
        const mx = (dx * shrink) / 2;
        const my = (dy * shrink) / 2;
        a.x += mx;
        a.y += my;
        b.x -= mx;
        b.y -= my;
        maxMove = Math.max(maxMove, Math.hypot(mx, my));
      }

      if (spanX >= spanY) {
        if (Math.abs(dy) > SLACK && Math.abs(dy) < ALIGN_TOLERANCE) {
          const my = (dy * ALIGN_PULL) / 2;
          a.y += my;
          b.y -= my;
          maxMove = Math.max(maxMove, Math.abs(my));
        }
      } else if (Math.abs(dx) > SLACK && Math.abs(dx) < ALIGN_TOLERANCE) {
        const mx = (dx * ALIGN_PULL) / 2;
        a.x += mx;
        b.x -= mx;
        maxMove = Math.max(maxMove, Math.abs(mx));
      }
    }

    // 2. Every pair: hold its tier's clearance.
    maxMove = Math.max(maxMove, separatePass(bodies, gaps, SEPARATE));

    if (maxMove < SETTLED_EPSILON) break;
  }

  // The straighten force above pulls against clearance wherever an unrelated
  // node sits inside the band, and the two settle on a compromise. Clearance is
  // the promise worth keeping, so it gets the last word: separation alone until
  // no pair is inside its gap.
  for (let pass = 0; pass < SETTLE_PASSES; pass++) {
    if (separatePass(bodies, gaps, SETTLE_SEPARATE) < SETTLED_EPSILON) break;
  }

  const placed = new Map<string, { x: number; y: number }>();
  for (const b of bodies) {
    placed.set(`${b.kind}:${b.id}`, {
      x: Math.round(clamp(b.x, b.halfW)),
      y: Math.round(clamp(b.y, b.halfH)),
    });
  }

  const apply = <T extends { id: string; x: number; y: number }>(nodes: T[], kind: CanvasNodeKind): T[] =>
    nodes.map((node) => {
      const pos = placed.get(`${kind}:${node.id}`);
      return pos && (pos.x !== node.x || pos.y !== node.y) ? { ...node, ...pos } : node;
    });

  return bakeEdgePortSides({
    triggers: apply(triggers, "trigger"),
    agents: apply(agents, "agent"),
    humans: apply(humans, "human"),
    fileUploads: apply(fileUploads, "file_upload"),
    edges,
  });
}

function clamp(value: number, half: number): number {
  const min = half + WORLD_MARGIN;
  const max = CANVAS_WORLD_PX - half - WORLD_MARGIN;
  return Math.min(max, Math.max(min, value));
}

function samePositions<T extends { id: string; x: number; y: number }>(xs: T[], ys: T[]): boolean {
  return (
    xs.length === ys.length &&
    xs.every((node, i) => {
      const other = ys[i]!;
      return other.id === node.id && other.x === node.x && other.y === node.y;
    })
  );
}

type NodePositions = {
  triggers: CanvasTrigger[];
  agents: CanvasAgent[];
  humans: CanvasHuman[];
  fileUploads: CanvasFileUpload[];
};

/**
 * True when every node sits where the other graph has it. The glide checks this
 * against what it last wrote: if anything else moved the graph mid-flight (a
 * drag, an undo, a dropped node), the glide steps aside rather than fighting it.
 */
export function nodePositionsMatch(a: NodePositions, b: NodePositions): boolean {
  return (
    samePositions(a.triggers, b.triggers) &&
    samePositions(a.agents, b.agents) &&
    samePositions(a.humans, b.humans) &&
    samePositions(a.fileUploads, b.fileUploads)
  );
}

/**
 * Stable identity for a set of node positions.
 *
 * The glide keeps one of these per frame it has written so it can recognise its
 * own output in constant time. It cannot simply compare against its most recent
 * write: a frame can run before React has committed the previous one, and
 * reading that lag as an outside edit would strand the glide part-way.
 */
export function nodePositionsSignature(p: NodePositions): string {
  const part = <T extends { id: string; x: number; y: number }>(xs: T[]) =>
    xs.map((n) => `${n.id}:${n.x}:${n.y}`).join(",");
  return `${part(p.triggers)}|${part(p.agents)}|${part(p.humans)}|${part(p.fileUploads)}`;
}

/** True when compacting would change nothing — no history entry, no glide. */
export function layoutsMatch(a: LayoutGraph, b: LayoutGraph): boolean {
  return (
    nodePositionsMatch(a, b) &&
    a.edges.length === b.edges.length &&
    a.edges.every((edge, i) => {
      const other = b.edges[i]!;
      return other.id === edge.id && other.fromSide === edge.fromSide && other.toSide === edge.toSide;
    })
  );
}

/**
 * Positions interpolated from `from` toward `to` — everything else (including
 * newly baked port sides) comes from `to`, so wires and nodes move as one.
 */
export function tweenNodePositions<T extends { id: string; x: number; y: number }>(
  from: T[],
  to: T[],
  t: number,
): T[] {
  if (t >= 1) return to;
  const startById = new Map(from.map((node) => [node.id, node]));
  return to.map((node) => {
    const start = startById.get(node.id);
    if (!start || (start.x === node.x && start.y === node.y)) return node;
    return {
      ...node,
      x: start.x + (node.x - start.x) * t,
      y: start.y + (node.y - start.y) * t,
    };
  });
}

/** One tween frame of a whole graph. */
export function tweenLayout(from: LayoutGraph, to: LayoutGraph, t: number): LayoutGraph {
  if (t >= 1) return to;
  return {
    triggers: tweenNodePositions(from.triggers, to.triggers, t),
    agents: tweenNodePositions(from.agents, to.agents, t),
    humans: tweenNodePositions(from.humans, to.humans, t),
    fileUploads: tweenNodePositions(from.fileUploads, to.fileUploads, t),
    edges: to.edges,
  };
}
