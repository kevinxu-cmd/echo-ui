/**
 * Multi-selection helpers for the workflow canvas — pure, so the marquee
 * hit-test and shift-click toggling are testable without pointer events.
 * A selection is a set of `workflowNodeKey(kind, id)` strings, matching the
 * keying the canvas already uses for expand state and collision sizes.
 */

import type { WireNodeRect } from "~/components/workflow/canvas-wire";
import { workflowNodeKey } from "~/components/workflow/canvas-wire";

/** Shared empty set so "no selection" keeps one referential identity. */
export const WORKFLOW_EMPTY_NODE_KEY_SET: ReadonlySet<string> = new Set();

/**
 * Keys of every node whose rect intersects the marquee spanned by `a`..`b`
 * (any two opposite corners, in world coords). Rects are centered on x/y, the
 * same convention as wire drop hit-testing. Touching counts as inside — a
 * marquee that visibly reaches a node should never leave it unselected.
 */
export function workflowNodeKeysInRect(
  rects: readonly WireNodeRect[],
  a: { x: number; y: number },
  b: { x: number; y: number },
): Set<string> {
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  const out = new Set<string>();
  for (const r of rects) {
    if (
      r.x - r.w / 2 <= right &&
      r.x + r.w / 2 >= left &&
      r.y - r.h / 2 <= bottom &&
      r.y + r.h / 2 >= top
    ) {
      out.add(workflowNodeKey(r.kind, r.id));
    }
  }
  return out;
}

/** Shift-click semantics: add the key if absent, remove it if present. */
export function workflowToggleNodeKey(prev: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(prev);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

/**
 * Drop keys of nodes that no longer exist (deleted, undone away). Returns
 * `prev` unchanged — same reference — when every key is still valid, so state
 * setters can bail out without re-rendering.
 */
export function workflowPruneNodeKeys(
  prev: ReadonlySet<string>,
  validKeys: readonly string[],
): ReadonlySet<string> {
  if (prev.size === 0) return prev;
  const valid = new Set(validKeys);
  let changed = false;
  const next = new Set<string>();
  for (const key of prev) {
    if (valid.has(key)) next.add(key);
    else changed = true;
  }
  return changed ? next : prev;
}

/** Same members? Keeps live marquee updates referentially stable between moves. */
export function workflowNodeKeySetsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const key of a) if (!b.has(key)) return false;
  return true;
}
