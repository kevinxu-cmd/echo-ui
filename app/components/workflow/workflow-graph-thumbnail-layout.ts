/**
 * Layout math for the workflow library card's graph thumbnail.
 *
 * Deliberately pure (no React, no SVG) so vitest can cover the topology
 * handling directly. The API sends topology only - see `WorkflowGraphShape` in
 * `app/workflow/schemas.py` - because the definition's optional `layout` blob
 * is canvas-authored and absent on most workflows. Re-deriving the layering
 * here means every card reads the same way regardless of how someone happened
 * to arrange their canvas.
 *
 * Same family of algorithm as the canvas' own `canvas-layout.ts` (longest-path
 * layering, left to right), but standalone: that one lays out real nodes in
 * world pixels with port routing, this one emits normalized 0..1 coordinates
 * for a ~40px-tall preview.
 */

/** One node as it arrives from the API - type only, no position. */
export type GraphShapeNode = { type: string };

/** Topology projection of a published definition. `edges` are index pairs. */
export type WorkflowGraphShape = {
  nodes: GraphShapeNode[];
  edges: number[][];
};

export type ThumbnailNode = {
  /** Index into the source `shape.nodes`. */
  index: number;
  type: string;
  /** Normalized 0..1, left to right. */
  x: number;
  /** Normalized 0..1, top to bottom. */
  y: number;
};

export type ThumbnailEdge = { from: number; to: number };

export type ThumbnailLayout = {
  nodes: ThumbnailNode[];
  edges: ThumbnailEdge[];
  /** Layer count - how many steps deep the workflow runs. */
  columns: number;
  /** Widest layer - how many nodes run concurrently at peak. */
  rows: number;
};

const EMPTY_LAYOUT: ThumbnailLayout = { nodes: [], edges: [], columns: 0, rows: 0 };

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Assign each node a layer via Kahn's algorithm, taking the longest path so a
 * join sits after every branch that feeds it.
 *
 * Cycles cannot reach here from a valid definition, but a `loop` node's
 * sub-graph is the obvious way one would, and a thumbnail must never hang the
 * library. When the queue drains with nodes left over, the lowest-index
 * survivor is force-started, which breaks the cycle and guarantees progress.
 */
function layerNodes(count: number, edges: ThumbnailEdge[]): number[] {
  const outs: number[][] = Array.from({ length: count }, () => []);
  const indegree = new Array<number>(count).fill(0);
  for (const { from, to } of edges) {
    outs[from].push(to);
    indegree[to] += 1;
  }

  const depth = new Array<number>(count).fill(0);
  const settled = new Array<boolean>(count).fill(false);
  const queue: number[] = [];
  for (let i = 0; i < count; i += 1) if (indegree[i] === 0) queue.push(i);

  let remaining = count;
  while (remaining > 0) {
    if (queue.length === 0) {
      const seed = settled.indexOf(false);
      if (seed === -1) break;
      indegree[seed] = 0;
      queue.push(seed);
    }
    const node = queue.shift()!;
    if (settled[node]) continue;
    settled[node] = true;
    remaining -= 1;
    for (const target of outs[node]) {
      if (depth[target] < depth[node] + 1) depth[target] = depth[node] + 1;
      indegree[target] -= 1;
      if (indegree[target] <= 0 && !settled[target]) queue.push(target);
    }
  }
  return depth;
}

/**
 * Order a layer's nodes by the median row of their already-placed parents, so
 * edges run mostly straight instead of criss-crossing. One pass, left to right
 * - full barycenter iteration is not worth it at this size.
 */
function orderWithinLayer(
  layer: number[],
  parents: number[][],
  rowOf: Map<number, number>,
): number[] {
  const keyed = layer.map((node, i) => {
    const placed = parents[node].map((p) => rowOf.get(p)).filter((r): r is number => r != null);
    // No placed parent (a second root, or a cycle we broke): keep source order.
    return { node, key: placed.length > 0 ? median(placed) : Number.POSITIVE_INFINITY, i };
  });
  keyed.sort((a, b) => a.key - b.key || a.i - b.i);
  return keyed.map((k) => k.node);
}

/**
 * Project a graph shape onto normalized 0..1 coordinates.
 *
 * Vertical spacing uses one pitch across the whole graph, with each layer
 * centered, so a 2-wide layer next to a 5-wide one reads as a narrower band
 * rather than the same band stretched.
 */
export function layoutGraphThumbnail(shape: WorkflowGraphShape | null | undefined): ThumbnailLayout {
  const count = shape?.nodes.length ?? 0;
  if (!shape || count === 0) return EMPTY_LAYOUT;

  // The API already drops self-edges, duplicates and unknown targets; this
  // guards the module against any other caller (and against a stale client).
  const seen = new Set<string>();
  const edges: ThumbnailEdge[] = [];
  for (const pair of shape.edges) {
    const [from, to] = pair;
    if (!Number.isInteger(from) || !Number.isInteger(to)) continue;
    if (from < 0 || to < 0 || from >= count || to >= count || from === to) continue;
    const key = `${from}-${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ from, to });
  }

  const depth = layerNodes(count, edges);
  const parents: number[][] = Array.from({ length: count }, () => []);
  for (const { from, to } of edges) parents[to].push(from);

  const columns = Math.max(...depth) + 1;
  const layers: number[][] = Array.from({ length: columns }, () => []);
  for (let i = 0; i < count; i += 1) layers[depth[i]].push(i);
  const rows = Math.max(...layers.map((l) => l.length));

  const rowOf = new Map<number, number>();
  const ordered = layers.map((layer) => {
    const sorted = orderWithinLayer(layer, parents, rowOf);
    sorted.forEach((node, row) => rowOf.set(node, row));
    return sorted;
  });

  const pitch = rows > 1 ? 1 / (rows - 1) : 0;
  const nodes: ThumbnailNode[] = [];
  ordered.forEach((layer, column) => {
    const top = 0.5 - ((layer.length - 1) * pitch) / 2;
    layer.forEach((node, row) => {
      nodes.push({
        index: node,
        type: shape.nodes[node].type,
        x: columns > 1 ? column / (columns - 1) : 0.5,
        // Single-row graphs fall out as 0.5 on their own: pitch is 0 there.
        y: top + row * pitch,
      });
    });
  });
  // Back to source order so callers can index into it directly.
  nodes.sort((a, b) => a.index - b.index);

  return { nodes, edges, columns, rows };
}
