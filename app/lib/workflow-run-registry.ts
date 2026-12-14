/**
 * Runs this browser is tracking, as an observable module store.
 *
 * A run's toast is driven from the root of the app rather than from the
 * workflow routes, so a run keeps reporting while the user is in chat, in the
 * library, anywhere. That is only possible if the list of runs to watch
 * outlives any one route, which is what this store is - the same pattern the
 * dataroom ingest tracker (`~/components/dataroom/dataroom-jobs`) already uses.
 */

export type TrackedRun = {
  runId: string;
  /** Shown in the toast title, e.g. "Running Support Escalation". */
  workflowName: string;
  /**
   * Deep link to a run's trace, with `{runId}` substituted at render time.
   *
   * A template rather than a finished URL because Resume starts a NEW run and
   * the toast follows it (see {@link supersedeRun}); the link has to follow too,
   * and only the host knows how its own URLs are shaped.
   */
  traceHrefTemplate: string;
  /**
   * Display names keyed by node id, so the toast can say "Classify intent"
   * rather than a raw id. Steps carry only ids; labels come from the graph.
   */
  nodeLabels: Record<string, string>;
  /**
   * Whether this viewer may cancel, retry, or decide checkpoints. The backend
   * restricts run mutations to the run's creator, so a viewer without the right
   * gets a toast with no action buttons instead of buttons that 403.
   */
  canMutate: boolean;
};

type Listener = () => void;
type SupersedeListener = (previousRunId: string, nextRunId: string) => void;

const listeners = new Set<Listener>();
const supersedeListeners = new Set<SupersedeListener>();

const EMPTY: readonly TrackedRun[] = Object.freeze([]);

let snapshot: readonly TrackedRun[] = EMPTY;

function commit(next: TrackedRun[]): void {
  snapshot = Object.freeze(next);
  for (const listener of [...listeners]) listener();
}

export function subscribeTrackedRuns(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTrackedRunsSnapshot(): readonly TrackedRun[] {
  return snapshot;
}

export function getTrackedRunsServerSnapshot(): readonly TrackedRun[] {
  return EMPTY;
}

/** Resolves a tracked run's trace link. */
export function runTraceHref(run: TrackedRun): string {
  return run.traceHrefTemplate.replace("{runId}", encodeURIComponent(run.runId));
}

/**
 * Starts (or refreshes) tracking for a run. Re-tracking the same id updates its
 * metadata in place rather than adding a duplicate, so a route that re-renders
 * with a better workflow name can simply call this again.
 */
export function trackRun(entry: TrackedRun): void {
  const at = snapshot.findIndex((run) => run.runId === entry.runId);
  if (at === -1) {
    commit([...snapshot, entry]);
    return;
  }
  if (sameEntry(snapshot[at], entry)) return;
  const next = [...snapshot];
  next[at] = entry;
  commit(next);
}

/**
 * Points tracking at the run that replaced another - a Resume on a failed run
 * starts a fresh run rather than continuing the old one.
 *
 * The entry keeps its position and all its metadata, and listeners are told, so
 * a host still on screen can move its own "active run" pointer over and keep
 * its last-run card and node badges describing what is actually executing.
 */
export function supersedeRun(previousRunId: string, nextRunId: string): void {
  const at = snapshot.findIndex((run) => run.runId === previousRunId);
  if (at === -1 || previousRunId === nextRunId) return;
  const next = snapshot
    .filter((run) => run.runId !== nextRunId)
    .map((run) => (run.runId === previousRunId ? { ...run, runId: nextRunId } : run));
  commit(next);
  for (const listener of [...supersedeListeners]) listener(previousRunId, nextRunId);
}

/** Hosts use this to follow a run of theirs that was retried from its toast. */
export function onRunSuperseded(listener: SupersedeListener): () => void {
  supersedeListeners.add(listener);
  return () => {
    supersedeListeners.delete(listener);
  };
}

/** Stops watching a run. Its toast is dismissed by the driver on unmount. */
export function untrackRun(runId: string): void {
  const next = snapshot.filter((run) => run.runId !== runId);
  if (next.length !== snapshot.length) commit(next);
}

/**
 * Value equality, so a host that re-renders with a freshly built `nodeLabels`
 * object does not churn the store - every commit would restart the toast's
 * dismiss timer.
 */
function sameEntry(a: TrackedRun, b: TrackedRun): boolean {
  return (
    a.workflowName === b.workflowName &&
    a.traceHrefTemplate === b.traceHrefTemplate &&
    a.canMutate === b.canMutate &&
    sameLabels(a.nodeLabels, b.nodeLabels)
  );
}

function sameLabels(a: Record<string, string>, b: Record<string, string>): boolean {
  if (a === b) return true;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => a[key] === b[key]);
}

/** Test-only reset. */
export function resetTrackedRuns(): void {
  commit([]);
  supersedeListeners.clear();
}
