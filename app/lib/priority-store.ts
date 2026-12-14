/**
 * The Priority queue as an observable module store.
 *
 * Same shape as `~/lib/workflow-run-registry` and the dataroom ingest tracker:
 * a frozen snapshot plus a listener set, read through `useSyncExternalStore`.
 * It lives outside React because the driver that fills it is mounted at the root
 * and must outlive every route, and because the open flag has to survive
 * navigation - each route renders its own `AppSidebar`, so component state there
 * would reset to closed on every page change.
 */
import type { PriorityItem, PriorityPayload, WorkflowActivityStatus } from "~/lib/priority-types";

export type PrioritySnapshot = {
  items: readonly PriorityItem[];
  workflowStatuses: Readonly<Record<string, WorkflowActivityStatus>>;
  /** True once a payload has landed. The driver uses this to avoid toasting the first poll. */
  seeded: boolean;
  /** Whether the sidebar is showing Priority instead of the route's own panel. */
  open: boolean;
};

type Listener = () => void;

const listeners = new Set<Listener>();
const refreshListeners = new Set<Listener>();

const EMPTY: PrioritySnapshot = Object.freeze({
  items: Object.freeze([]) as readonly PriorityItem[],
  workflowStatuses: Object.freeze({}),
  seeded: false,
  open: false,
});

let snapshot: PrioritySnapshot = EMPTY;

/**
 * Bumped only by `clearPriority`. The driver captures this immediately before
 * issuing a poll and compares it after the response resolves; a mismatch means
 * a logout (or test reset) happened mid-flight, so the response belongs to a
 * session that no longer owns this store and must not be applied.
 * Deliberately not bumped by `setPriorityPayload` or anything else - only a
 * clear invalidates in-flight work.
 */
let epoch = 0;

function commit(next: PrioritySnapshot): void {
  snapshot = Object.freeze(next);
  for (const listener of [...listeners]) listener();
}

export function subscribePriority(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPrioritySnapshot(): PrioritySnapshot {
  return snapshot;
}

export function getPriorityServerSnapshot(): PrioritySnapshot {
  return EMPTY;
}

/** Current invalidation epoch. See {@link clearPriority}. */
export function getPriorityEpoch(): number {
  return epoch;
}

/**
 * Replaces the queue. No-ops when the payload is value-identical to the current
 * one, so a poll that finds nothing new does not re-render every subscriber -
 * this runs every 30 seconds on every open tab.
 */
export function setPriorityPayload(payload: PriorityPayload): void {
  if (
    snapshot.seeded &&
    sameItems(snapshot.items, payload.items) &&
    sameStatuses(snapshot.workflowStatuses, payload.workflowStatuses)
  ) {
    return;
  }
  commit({
    items: Object.freeze([...payload.items]),
    workflowStatuses: Object.freeze({ ...payload.workflowStatuses }),
    seeded: true,
    open: snapshot.open,
  });
}

/**
 * Removes a run's items immediately after a successful decision or cancel, so a
 * cleared row does not linger for up to a full poll interval. The next poll is
 * the source of truth; at worst it re-adds the row for one cycle if the backend
 * had not committed yet.
 */
export function dismissPriorityRun(runId: string): void {
  const next = snapshot.items.filter((item) => item.runId !== runId);
  if (next.length === snapshot.items.length) return;
  commit({ ...snapshot, items: Object.freeze(next) });
}

export function openPriority(): void {
  if (!snapshot.open) commit({ ...snapshot, open: true });
}

export function closePriority(): void {
  if (snapshot.open) commit({ ...snapshot, open: false });
}

export function togglePriority(): void {
  commit({ ...snapshot, open: !snapshot.open });
}

/** Asks the driver to poll now rather than waiting out the interval. */
export function requestPriorityRefresh(): void {
  for (const listener of [...refreshListeners]) listener();
}

export function onPriorityRefreshRequest(listener: Listener): () => void {
  refreshListeners.add(listener);
  return () => {
    refreshListeners.delete(listener);
  };
}

/**
 * Call after a run mutation succeeds, from either the toast or a route fetcher.
 * Drops the row now and re-polls so the queue reflects the decision rather than
 * waiting out the interval.
 */
export function priorityDocumentReviewed(
  documentId: string,
  resolved: boolean,
): void {
  if (resolved) {
    const next = snapshot.items.filter(
      (item) => item.id !== `doc:${documentId}`,
    );
    if (next.length !== snapshot.items.length)
      commit({ ...snapshot, items: Object.freeze(next) });
  }
  requestPriorityRefresh();
}

export function priorityRunResolved(runId: string): void {
  dismissPriorityRun(runId);
  requestPriorityRefresh();
}

/**
 * Every field, not just identity. A guard that ignores a field silently
 * strands subscribers on a stale value for it - the same completeness
 * `workflow-run-registry`'s `sameEntry` applies to `TrackedRun`.
 */
function sameItems(a: readonly PriorityItem[], b: readonly PriorityItem[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index];
    return (
      item.id === other.id &&
      item.group === other.group &&
      item.kind === other.kind &&
      item.title === other.title &&
      item.href === other.href &&
      item.at === other.at &&
      item.runId === other.runId &&
      item.createdBy === other.createdBy &&
      item.waitingStep?.id === other.waitingStep?.id &&
      item.waitingStep?.nodeType === other.waitingStep?.nodeType &&
      item.waitingStep?.reviewFormat === other.waitingStep?.reviewFormat
    );
  });
}

function sameStatuses(
  a: Readonly<Record<string, WorkflowActivityStatus>>,
  b: Readonly<Record<string, WorkflowActivityStatus>>,
): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => a[key] === b[key]);
}

/**
 * Resets the queue to its pre-login state on logout. Root stays mounted across
 * a client-side logout redirect, so the driver's `[]` effect never re-runs and
 * the module store would otherwise keep the previous session's snapshot - a
 * tenant boundary crossing if a different user logs in on the same tab.
 *
 * Unlike `resetPriority`, listeners are left in place: the driver and every
 * mounted `useSyncExternalStore` subscriber must keep receiving updates from
 * the session that logs in next. Resetting `seeded` to false is deliberate
 * too, so the new session's first poll seeds silently instead of diffing
 * against the previous user's items and toasting every one of them.
 *
 * Also bumps the epoch, so a poll already in flight when this runs cannot
 * repopulate the store when it resolves - see {@link getPriorityEpoch}. This
 * is defence in depth: the logout flow is now a real browser navigation that
 * tears the driver down before its fetch resolves, but nothing about the
 * store itself should depend on that being true.
 */
export function clearPriority(): void {
  epoch += 1;
  commit(EMPTY);
}

/** Test-only reset. */
export function resetPriority(): void {
  snapshot = EMPTY;
  epoch = 0;
  listeners.clear();
  refreshListeners.clear();
}
