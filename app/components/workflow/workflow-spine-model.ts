/**
 * Pure derivation of the workflow "spine": the graph flattened into an ordered,
 * file-tree-shaped stage index.
 *
 * The spine is a persistent index, not a trace. Its order comes from the graph
 * alone (longest path from the triggers, the same layering `canvas-serialize`
 * uses to place unpositioned graphs), so the same workflow always yields the
 * same spine and switching runs only repaints per-node state - it never
 * reorders the list.
 *
 * Layer == column == concurrency: nodes sharing a layer have no defined order
 * relative to each other, so a layer holding 2+ nodes becomes a group ("folder")
 * rather than a run of sibling rows that would imply an ordering that does not
 * exist. Loop nodes are leaves carrying an iteration count; the component
 * expands them into per-iteration children.
 */


import type { CanvasGraph, CanvasNodeKind } from "./canvas-model";
import { tr } from "~/lib/tr";

/** A single node in the spine. */
export type SpineLeaf = {
  type: "leaf";
  /** Graph node id - the join key shared with the map, waterfall, and inspector. */
  id: string;
  kind: CanvasNodeKind;
  label: string;
  /** Secondary identity (e.g. "Agent_2"); null when it would repeat `label`. */
  sublabel: string | null;
  depth: number;
  /** Executions recorded for this node in the selected run; null outside run mode. */
  iterations: number | null;
};

/** A layer holding more than one node - concurrent branches, drawn as a folder. */
export type SpineGroup = {
  type: "group";
  /** Synthetic id (`group:<layer>`); never a graph node id. */
  id: string;
  label: string;
  depth: number;
  children: SpineLeaf[];
};

export type SpineEntry = SpineLeaf | SpineGroup;

export type BuildSpineOptions = {
  /** Display label per node id, resolved by the host (library agent names). */
  labels?: Record<string, string>;
  /** Execution count per node id - a count > 1 marks a loop. */
  iterationsByNode?: Record<string, number>;
};

type NodeRef = { id: string; kind: CanvasNodeKind };

/** Layer key must include the kind: ids are only unique within a kind. */
function refKey(kind: CanvasNodeKind, id: string): string {
  return `${kind}:${id}`;
}

function collectNodes(graph: CanvasGraph): NodeRef[] {
  return [
    ...graph.triggers.map((t) => ({ id: t.id, kind: "trigger" as const })),
    ...graph.agents.map((a) => ({ id: a.id, kind: "agent" as const })),
    ...(graph.humans ?? []).map((h) => ({ id: h.id, kind: "human" as const })),
    ...(graph.fileUploads ?? []).map((f) => ({ id: f.id, kind: "file_upload" as const })),
  ];
}

/**
 * Longest path from the triggers, mirroring the first-placement layering in
 * `canvas-serialize` so the spine's order matches the map's columns. Roots stand in for triggers when a graph has none
 * (a fragment mid-edit), and the relaxation is guarded so a graph that somehow
 * carries a cycle terminates instead of spinning - `canvas.tsx` rejects cycles
 * at wire time, but the spine must not depend on that holding.
 */
export function spineLayers(graph: CanvasGraph): NodeRef[][] {
  const nodes = collectNodes(graph);
  if (nodes.length === 0) return [];

  const byKey = new Map<string, NodeRef>();
  for (const node of nodes) byKey.set(refKey(node.kind, node.id), node);

  const outgoing = new Map<string, string[]>();
  for (const node of nodes) outgoing.set(refKey(node.kind, node.id), []);
  const hasIncoming = new Set<string>();
  for (const edge of graph.edges) {
    const from = refKey(edge.fromKind, edge.fromId);
    const to = refKey(edge.toKind, edge.toId);
    if (!outgoing.has(from) || !byKey.has(to)) continue;
    outgoing.get(from)!.push(to);
    hasIncoming.add(to);
  }

  const layer = new Map<string, number>();
  for (const key of byKey.keys()) layer.set(key, 0);

  let changed = true;
  let guard = byKey.size + 2;
  while (changed && guard-- > 0) {
    changed = false;
    for (const from of byKey.keys()) {
      const next = (layer.get(from) ?? 0) + 1;
      for (const to of outgoing.get(from) ?? []) {
        if (next > (layer.get(to) ?? 0)) {
          layer.set(to, next);
          changed = true;
        }
      }
    }
  }

  // Orphans (no edges at all) would otherwise pile into layer 0 alongside the
  // trigger and read as concurrent with it; they are unreachable, so park them
  // in their own trailing layer.
  const orphans = nodes.filter(
    (n) =>
      (outgoing.get(refKey(n.kind, n.id))?.length ?? 0) === 0 &&
      !hasIncoming.has(refKey(n.kind, n.id)) &&
      n.kind !== "trigger",
  );
  const orphanKeys = new Set(orphans.map((n) => refKey(n.kind, n.id)));

  const placed = nodes.filter((n) => !orphanKeys.has(refKey(n.kind, n.id)));
  const maxLayer = placed.reduce((m, n) => Math.max(m, layer.get(refKey(n.kind, n.id)) ?? 0), 0);

  const layers: NodeRef[][] = Array.from({ length: maxLayer + 1 }, () => []);
  // Iterating `nodes` (not the layer map) keeps within-layer order stable and
  // graph-declaration-ordered, which is what the canvas draws top to bottom.
  for (const node of placed) {
    layers[layer.get(refKey(node.kind, node.id)) ?? 0]!.push(node);
  }
  if (orphans.length > 0) layers.push(orphans);

  return layers.filter((entries) => entries.length > 0);
}

function leafFor(
  ref: NodeRef,
  depth: number,
  labels: Record<string, string>,
  numbers: Record<string, string>,
  iterationsByNode: Record<string, number>,
): SpineLeaf {
  const number = numbers[ref.id] ?? null;
  const named = labels[ref.id] ?? null;
  const fallback =
    ref.kind === "trigger"
      ? tr("workflow.triggerLabel", "Trigger")
      : ref.kind === "human"
        ? tr("workflow.palette.checkpoint", "Checkpoint")
        : ref.kind === "file_upload"
          ? tr("workflow.palette.fileUpload", "Upload file")
          : ref.id;
  const label = named ?? number ?? fallback;
  const iterations = iterationsByNode[ref.id] ?? null;
  return {
    type: "leaf",
    id: ref.id,
    kind: ref.kind,
    label,
    sublabel: number != null && number !== label ? number : null,
    depth,
    iterations,
  };
}

/**
 * Build the spine. Single-node layers become leaves at depth 0; layers with
 * concurrent branches become a group whose children sit at depth 1.
 */
export function buildWorkflowSpine(
  graph: CanvasGraph,
  options: BuildSpineOptions = {},
): SpineEntry[] {
  const labels = options.labels ?? {};
  const iterationsByNode = options.iterationsByNode ?? {};
  // Agent_N numbering must match the canvas, which numbers by graph order over
  // agents only - so derive it here rather than accepting it as an input that
  // could drift from the map.
  const numbers: Record<string, string> = {};
  graph.agents.forEach((agent, index) => {
    numbers[agent.id] = `Agent_${index + 1}`;
  });

  const layers = spineLayers(graph);
  const entries: SpineEntry[] = [];

  layers.forEach((refs, index) => {
    if (refs.length === 1) {
      entries.push(leafFor(refs[0]!, 0, labels, numbers, iterationsByNode));
      return;
    }
    entries.push({
      type: "group",
      id: `group:${index}`,
      label: tr("workflow.spine.parallel", "Parallel"),
      depth: 0,
      children: refs.map((ref) => leafFor(ref, 1, labels, numbers, iterationsByNode)),
    });
  });

  return entries;
}

/** Flatten to the visible rows, honoring which groups are collapsed. */
export function visibleSpineRows(
  entries: readonly SpineEntry[],
  collapsedGroupIds: ReadonlySet<string>,
): SpineEntry[] {
  const rows: SpineEntry[] = [];
  for (const entry of entries) {
    rows.push(entry);
    if (entry.type === "group" && !collapsedGroupIds.has(entry.id)) {
      rows.push(...entry.children);
    }
  }
  return rows;
}

/** Every leaf in spine order - the drawer's previous/next collection. */
export function spineLeaves(entries: readonly SpineEntry[]): SpineLeaf[] {
  const leaves: SpineLeaf[] = [];
  for (const entry of entries) {
    if (entry.type === "leaf") leaves.push(entry);
    else leaves.push(...entry.children);
  }
  return leaves;
}
