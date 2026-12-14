/**
 * "Expand all nodes" bookkeeping for the canvas hosts.
 *
 * Node detail used to be per-node local state, so there was no way to open
 * every node at once. The hosts (`WorkflowCanvas`, `WorkflowGraphView`) now own
 * the expanded set keyed by `workflowNodeKey`, and each node is controlled from
 * it — that is what makes one toolbar button able to expand the whole graph
 * while a single chevron still toggles just its own node.
 */

import type {
  CanvasAgent,
  CanvasFileUpload,
  CanvasHuman,
  CanvasTrigger,
} from "~/components/workflow/canvas-model";
import { workflowNodeKey } from "~/components/workflow/canvas-wire";

/** Every node key on the canvas, in render order (trigger → agent → human). */
export function workflowAllNodeKeys(
  triggers: readonly Pick<CanvasTrigger, "id">[],
  agents: readonly Pick<CanvasAgent, "id">[],
  humans: readonly Pick<CanvasHuman, "id">[],
  fileUploads: readonly Pick<CanvasFileUpload, "id">[],
): string[] {
  return [
    ...triggers.map((t) => workflowNodeKey("trigger", t.id)),
    ...agents.map((a) => workflowNodeKey("agent", a.id)),
    ...humans.map((h) => workflowNodeKey("human", h.id)),
    ...fileUploads.map((f) => workflowNodeKey("file_upload", f.id)),
  ];
}

/**
 * True only when there is at least one node and all of them are expanded.
 * An empty graph is not "all expanded" — the button has nothing to act on.
 */
export function workflowAllNodesExpanded(
  allKeys: readonly string[],
  expandedKeys: ReadonlySet<string>,
): boolean {
  return allKeys.length > 0 && allKeys.every((key) => expandedKeys.has(key));
}

/**
 * Toggle target for the toolbar button: collapse everything when all nodes are
 * already open, otherwise expand everything. Partial states expand, so the
 * button always makes progress toward "all open" on first click.
 *
 * Keys of nodes that no longer exist are dropped, so deleting an expanded node
 * cannot leave the set permanently short of `allKeys`.
 */
export function workflowToggleAllExpanded(
  allKeys: readonly string[],
  expandedKeys: ReadonlySet<string>,
): Set<string> {
  return workflowAllNodesExpanded(allKeys, expandedKeys) ? new Set() : new Set(allKeys);
}

/** Set/clear one node's expanded flag, returning the previous set when nothing changes. */
export function workflowSetNodeExpanded(
  expandedKeys: ReadonlySet<string>,
  key: string,
  expanded: boolean,
): ReadonlySet<string> {
  if (expandedKeys.has(key) === expanded) return expandedKeys;
  const next = new Set(expandedKeys);
  if (expanded) next.add(key);
  else next.delete(key);
  return next;
}
