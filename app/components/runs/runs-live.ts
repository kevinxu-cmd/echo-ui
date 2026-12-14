import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";

import { runsQueryToParams, type RunsQueryState } from "~/components/runs/runs-url-state";
import { usePoll } from "~/hooks/use-poll";
import type {
  OrgRunStats,
  RunSummary,
  WorkflowRunRollup,
  WorkflowRunStatus,
} from "~/lib/workflows.mappers";

export const RUNS_LIVE_PATH = "/api/runs/live";
const RUNS_POLL_INTERVAL_MS = 10_000;
export const RUNS_FULL_REFRESH_EVERY = 6;

export type RunsWaitingView = {
  stepId: string | null;
  question: string | null;
  waitingSince: number;
  /** "email" when the waiting checkpoint's input must be reviewed on the run page before approval. */
  reviewFormat: "email" | null;
};

export type RunsWorkflowRow = WorkflowRunRollup & {
  lastRunStatus: WorkflowRunStatus | null;
  unavailable: boolean;
};

export type RunsLiveData = {
  view: string;
  runs: RunSummary[] | null;
  total: number | null;
  stats: OrgRunStats | null;
  waitingRuns: RunSummary[] | null;
  waitingByRunId: Record<string, RunsWaitingView>;
  workflowRows: RunsWorkflowRow[] | null;
  degraded: boolean;
};

export type RunsView = {
  runs: RunSummary[];
  total: number;
  stats: OrgRunStats;
  workflowRows: RunsWorkflowRow[];
  waitingRuns: RunSummary[];
  waitingByRunId: Record<string, RunsWaitingView>;
  degraded: boolean;
};

export function runsLiveView(serverNow: number, query: RunsQueryState): string {
  return `${serverNow}:${runsQueryToParams(query).toString()}`;
}

export function runsLiveHref(opts: {
  query: RunsQueryState;
  view: string;
  knownWaitingIds: readonly string[];
  full: boolean;
}): string {
  const params = runsQueryToParams(opts.query);
  params.set("grain", opts.query.grain);
  params.set("view", opts.view);
  if (opts.full) params.set("full", "1");
  else if (opts.knownWaitingIds.length > 0) params.set("known", opts.knownWaitingIds.join(","));
  return `${RUNS_LIVE_PATH}?${params.toString()}`;
}

export function parseKnownWaitingIds(params: URLSearchParams): Set<string> {
  if (params.get("full") === "1") return new Set();
  return new Set(
    (params.get("known") ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

export function mergeRunsLive(prev: RunsLiveData | null, data: RunsLiveData): RunsLiveData {
  const base = prev != null && prev.view === data.view ? prev : null;
  return {
    view: data.view,
    runs: data.runs ?? base?.runs ?? null,
    total: data.total ?? base?.total ?? null,
    stats: data.stats ?? base?.stats ?? null,
    waitingRuns: data.waitingRuns ?? base?.waitingRuns ?? null,
    waitingByRunId: { ...(base?.waitingByRunId ?? {}), ...data.waitingByRunId },
    workflowRows: data.workflowRows ?? base?.workflowRows ?? null,
    degraded: data.degraded,
  };
}

export function resolveRunsView(loaded: RunsView, live: RunsLiveData | null): RunsView {
  if (live == null) return loaded;
  const waitingRuns = live.waitingRuns ?? loaded.waitingRuns;
  const views = { ...loaded.waitingByRunId, ...live.waitingByRunId };
  const waitingByRunId: Record<string, RunsWaitingView> = {};
  for (const run of waitingRuns) {
    if (views[run.id] != null) waitingByRunId[run.id] = views[run.id];
  }
  const workflowRows = live.workflowRows ?? loaded.workflowRows;
  return {
    runs: live.runs ?? loaded.runs,
    total: live.total ?? loaded.total,
    stats: live.stats ?? loaded.stats,
    workflowRows,
    waitingRuns,
    waitingByRunId,
    degraded: live.degraded || workflowRows.some((row) => row.unavailable),
  };
}

export function useRunsLive(opts: {
  serverNow: number;
  query: RunsQueryState;
  loaded: RunsView;
}): RunsView {
  const { serverNow, query, loaded } = opts;
  const view = runsLiveView(serverNow, query);
  const fetcher = useFetcher<RunsLiveData>();
  const [live, setLive] = useState<RunsLiveData | null>(null);
  const resolved = resolveRunsView(loaded, live != null && live.view === view ? live : null);

  const latest = useRef({ fetcher, query, view, resolved });
  useEffect(() => {
    latest.current = { fetcher, query, view, resolved };
  });
  const ticks = useRef(0);
  useEffect(() => {
    ticks.current = 0;
  }, [view]);

  usePoll(RUNS_POLL_INTERVAL_MS, () => {
    const current = latest.current;
    if (current.fetcher.state !== "idle") return;
    ticks.current += 1;
    const full = ticks.current % RUNS_FULL_REFRESH_EVERY === 0;
    current.fetcher.load(
      runsLiveHref({
        query: current.query,
        view: current.view,
        knownWaitingIds: Object.keys(current.resolved.waitingByRunId),
        full,
      }),
    );
  });

  useEffect(() => {
    if (fetcher.data == null) return;
    const data = fetcher.data;
    setLive((prev) => mergeRunsLive(prev, data));
  }, [fetcher.data]);

  return resolved;
}
