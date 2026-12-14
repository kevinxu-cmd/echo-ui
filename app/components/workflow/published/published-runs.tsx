/**
 * Published Runs page, list state: privacy note, reliability tiles, filter
 * toolbar, and the run table (design doc section 2.4). This page is where
 * operational work deliberately lives, so the Overview stays an adoption page.
 *
 * The table carries metadata only. A run's payloads are reachable one level
 * deeper (the trace view), where the server has already redacted them for
 * viewers outside `createdBy == viewer || canWrite`. The design doc's Subject
 * column is omitted: no run field carries a subject today, and deriving one
 * from `run.input` would leak payload past the visibility rule.
 */

import { useMemo, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns/formatDistanceToNowStrict";
import { zhTW } from "date-fns/locale/zh-TW";
import { ChevronRight, ListX, Lock, Play, RotateCcw, Square } from "lucide-react";

import { useTimeZone } from "~/hooks/use-time-zone";
import { Button } from "~/components/ui/atoms/button";
import { Spinner } from "~/components/ui/atoms/spinner";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { StatTile } from "~/components/ui/molecules/stat-tile";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/molecules/select";
import { StatusChip } from "~/components/workflow/step-io";
import {
  formatCost,
  formatDurationMs,
  isTerminalRunStatus,
  runStatusChip,
} from "~/lib/workflow-view";
import type { RunSummary, WorkflowRunStatus, WorkflowTriggerType } from "~/lib/workflows.mappers";
import { useTranslation } from "react-i18next";
import { formatShortDate } from "~/utils/format";
import { triggerLabel } from "~/components/workflow/workflow-card-logic";
import { formatSuccessRate } from "./published-overview-logic";
import { Skeleton } from "~/components/ui/atoms/skeleton";
import {
  DEFAULT_RUNS_FILTER,
  deriveRunsTiles,
  filterRuns,
  type RunsFilter,
} from "./published-runs-logic";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const RUNS_GRID =
  // The Run column holds a short ordinal now ("12"), not an 8-char hash.
  "grid w-full min-w-[52rem] grid-cols-[minmax(6rem,0.9fr)_3rem_minmax(4.5rem,0.7fr)_minmax(4.5rem,0.6fr)_minmax(4.5rem,0.6fr)_minmax(7rem,1fr)_minmax(6rem,0.9fr)_4rem] items-center gap-x-3 px-3";

const STATUS_OPTIONS: readonly WorkflowRunStatus[] = [
  "succeeded",
  "failed",
  "running",
  "waiting",
  "pending",
  "cancelled",
  "rejected",
];

/** Ghost rows in the empty table - enough to read as a list, not a mistake. */
const GHOST_ROW_COUNT = 5;

const RANGE_KEYS: Record<RunsFilter["range"], string> = {
  "24h": "workflow.runs.rangeLast24h",
  "7d": "workflow.runs.rangeLast7d",
  "30d": "workflow.runs.rangeLast30d",
  all: "workflow.runs.rangeAll",
};
const RANGE_FALLBACKS: Record<RunsFilter["range"], string> = {
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  all: "All time",
};

function formatRelative(ts: number, language: string): string {
  return formatDistanceToNowStrict(new Date(ts), {
    addSuffix: true,
    roundingMethod: "floor",
    locale: language === "zh-TW" ? zhTW : undefined,
  });
}

function PrivacyNote() {
  const { t } = useTranslation("common");
  return (
    <p className="flex items-center gap-2 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2 text-small font-medium text-[var(--text-secondary)]">
      <Lock className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
      {t("workflow.runs.privacyNote", "Everyone can see how a run went. Inputs and outputs open only on runs you started, or if you can edit this workflow.")}
    </p>
  );
}

/** A tile whose figure has nothing to report: label stays, value ghosts. */
function GhostTile({ label, detail }: { label: string; detail: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-4 py-3">
      <p className="truncate text-small font-medium leading-4 text-[var(--text-muted)]">{label}</p>
      {/* Matches StatTile's 32px value line so tiles never change height. */}
      <span className="flex h-8 items-center">
        <Skeleton pulse={false} className="h-[22px] w-[84px] rounded-[6px]" />
      </span>
      <span className="text-[11px] font-medium text-[var(--text-disabled)]">{detail}</span>
    </div>
  );
}

/** The table's shape with nothing in it: real headers, ghosted rows. */
function GhostTable() {
  const { t } = useTranslation("common");
  return (
    <div className="overflow-x-auto rounded-[10px] border border-solid border-[var(--border-subtle)]">
      <div
        className={`${RUNS_GRID} border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-tertiary)] py-2 text-[11px] font-semibold tracking-wide text-[var(--text-disabled)]`}
      >
        <span>{t("workflow.runs.colStatus", "Status")}</span>
        <span>{t("workflow.runs.colRun", "Run")}</span>
        <span>{t("workflow.runs.colTrigger", "Trigger")}</span>
        <span>{t("workflow.runs.colDuration", "Duration")}</span>
        <span>{t("workflow.runs.colCost", "Cost")}</span>
        <span>{t("workflow.runs.colStarted", "Started")}</span>
        <span>{t("workflow.runs.colBy", "By")}</span>
        <span aria-hidden />
      </div>
      {Array.from({ length: GHOST_ROW_COUNT }, (_, row) => (
        <div
          key={row}
          aria-hidden
          className={`${RUNS_GRID} border-b border-solid border-[var(--border-subtle)] py-2.5 last:border-b-0`}
        >
          <Skeleton pulse={false} className="h-[18px] w-[76px] rounded-full" />
          <Skeleton pulse={false} className="h-[10px] w-[24px] rounded-[6px]" />
          <Skeleton pulse={false} className="h-[10px] w-[56px] rounded-[6px]" />
          <Skeleton pulse={false} className="h-[10px] w-[44px] rounded-[6px]" />
          <Skeleton pulse={false} className="h-[10px] w-[40px] rounded-[6px]" />
          <Skeleton pulse={false} className="h-[10px] w-[64px] rounded-[6px]" />
          <Skeleton pulse={false} className="h-[10px] w-[48px] rounded-[6px]" />
          <span />
        </div>
      ))}
    </div>
  );
}

function RunRow({
  run,
  currentUserId,
  onOpen,
  onCancel,
  cancelling,
  onRetry,
  retrying,
}: {
  run: RunSummary;
  currentUserId: string;
  onOpen: (runId: string) => void;
  onCancel: (runId: string) => void;
  cancelling: boolean;
  onRetry: (runId: string) => void;
  retrying: boolean;
}) {
  const { t, i18n } = useTranslation("common");
  const stoppable = !isTerminalRunStatus(run.status);
  const retryable = run.status === "failed";
  return (
    <div className="relative min-w-[52rem] border-b border-solid border-[var(--border-subtle)] last:border-b-0">
      <button
        type="button"
        onClick={() => onOpen(run.id)}
        aria-label={
          run.runNumber > 0
            ? t("workflow.runs.openRunNumber", "Open run {{number}}", { number: run.runNumber })
            : t("runs.openRun", "Open run")
        }
        className={`${RUNS_GRID} cursor-pointer py-2.5 text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-secondary)] focus:outline-none focus-visible:bg-[var(--bg-secondary)]`}
      >
        <StatusChip status={run.status} />
        <span
          className="truncate text-small font-medium text-[var(--text-primary)] tabular-nums"
        >
          {run.runNumber > 0 ? run.runNumber : "-"}
        </span>
        <span className="truncate text-small font-medium text-[var(--text-secondary)]">
          {triggerLabel(run.triggerType)}
        </span>
        <span className="text-small font-medium text-[var(--text-secondary)] tabular-nums">
          {formatDurationMs(run.durationMs)}
        </span>
        <span className="text-small font-medium text-[var(--text-secondary)] tabular-nums">
          {formatCost(run.totalCost)}
        </span>
        <span className="truncate text-small font-medium text-[var(--text-secondary)] tabular-nums">
          {formatRelative(run.createdAt, i18n.language)}
        </span>
        <span className="truncate text-small font-medium text-[var(--text-secondary)]">
          {run.createdBy === currentUserId ? t("common.you", "you") : run.createdByName ?? t("common.unknown", "Unknown")}
        </span>
        <span className="flex items-center justify-end gap-1 text-[var(--text-muted)]">
          <span className="size-6 shrink-0" aria-hidden />
          <ChevronRight className="size-4" strokeWidth={2} aria-hidden />
        </span>
      </button>
      {stoppable ? (
        <Tooltip label={cancelling ? undefined : t("runs.stopRun", "Stop run")}>
          <Button
            variant="secondary"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              onCancel(run.id);
            }}
            disabled={cancelling}
            aria-label={t("runs.stopRun", "Stop run")}
            className="absolute right-7 top-1/2 size-6 -translate-y-1/2 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--accent-red)] active:bg-transparent"
          >
            {cancelling ? <Spinner className="size-3.5" /> : <Square className="size-3.5" strokeWidth={2} aria-hidden />}
          </Button>
        </Tooltip>
      ) : retryable ? (
        <Tooltip label={retrying ? undefined : t("workflow.runs.retryFromFailed", "Retry from the failed step")}>
          <Button
            variant="secondary"
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              onRetry(run.id);
            }}
            disabled={retrying}
            aria-label={t("workflow.runs.retryFromFailedAria", "Retry run from the failed step")}
            className="absolute right-7 top-1/2 size-6 -translate-y-1/2 rounded-[6px] text-[var(--text-muted)] hover:text-[var(--text-primary)] active:bg-transparent"
          >
            {retrying ? <Spinner className="size-3.5" /> : <RotateCcw className="size-3.5" strokeWidth={2} aria-hidden />}
          </Button>
        </Tooltip>
      ) : null}
    </div>
  );
}

export function PublishedRuns({
  runs,
  lifetimeTotal,
  workflowCreatedAt,
  currentUserId,
  onOpenRun,
  onCancelRun,
  cancellingRunId,
  onRetryRun,
  retrying,
  onRunNow,
  runDisabled,
  running,
}: {
  /** The fetched (and server-redacted) run window, newest first. */
  runs: RunSummary[];
  lifetimeTotal: number;
  workflowCreatedAt: number;
  currentUserId: string;
  onOpenRun: (runId: string) => void;
  onCancelRun: (runId: string) => void;
  cancellingRunId: string | null;
  onRetryRun: (runId: string) => void;
  retrying: boolean;
  /** Manual trigger, offered where there is no history to look at yet. */
  onRunNow: () => void;
  runDisabled: boolean;
  running: boolean;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const [filter, setFilter] = useState<RunsFilter>(DEFAULT_RUNS_FILTER);
  const isFiltered =
    filter.status !== "all" ||
    filter.trigger !== "all" ||
    filter.range !== "all" ||
    filter.query.trim() !== "";

  // A per-render clock is enough: the 4s revalidation poll re-renders anyway.
  const nowMs = Date.now();
  const filtered = useMemo(() => filterRuns(runs, filter, nowMs), [runs, filter, nowMs]);
  const tiles = useMemo(() => deriveRunsTiles(filtered), [filtered]);
  // Runs can exist with none finished (all still running or waiting); the
  // rate/duration figures must say so rather than render a bare dash.
  const hasFinished = tiles.sampleSize > 0;
  const triggerOptions = useMemo(
    () => [...new Set(runs.map((run) => run.triggerType))] as WorkflowTriggerType[],
    [runs],
  );

  // Nothing has ever run: show the page's shape ghosted rather than a lone
  // sentence, and drop the toolbar - there is nothing to filter.
  if (runs.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PrivacyNote />
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          <GhostTile label={t("workflow.runs.totalRuns", "Total runs")} detail={t("workflow.runs.noneYet", "none yet")} />
          <GhostTile label={t("workflow.runs.successRate", "Success rate")} detail={t("workflow.runs.noFinishedRunsYet", "no finished runs yet")} />
          <GhostTile label={t("workflow.runs.medianDuration", "Median duration")} detail={t("workflow.runs.noTimingsRecorded", "no timings recorded")} />
          <GhostTile label={t("workflow.runs.needsAttention", "Needs attention")} detail={t("workflow.runs.nothingWaiting", "nothing waiting")} />
        </div>
        <GhostTable />
        {/* Overview's Run is the main manual trigger; this one saves a trip
            back when the empty history is what the viewer is looking at. */}
        <div className="flex flex-col items-center gap-2.5">
          <p className="text-center text-small text-[var(--text-secondary)]">
            {t("workflow.runs.noRunsYet", "No runs yet.")}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={onRunNow}
            disabled={runDisabled}
            className="rounded-[8px] px-2.5"
          >
            {running ? <Spinner className="size-3.5" /> : <Play className="size-3.5" strokeWidth={2} aria-hidden />}
            {t("workflow.runs.runNow", "Run now")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PrivacyNote />

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatTile label={t("workflow.runs.totalRuns", "Total runs")} value={lifetimeTotal.toLocaleString("en-US")}>
          <span className="text-[11px] font-medium text-[var(--text-disabled)] tabular-nums">
            {t("workflow.runs.sinceDate", "since {{date}}", { date: formatShortDate(workflowCreatedAt, timeZone) })}
          </span>
        </StatTile>
        {hasFinished ? (
          <StatTile
            label={t("workflow.runs.successRate", "Success rate")}
            qualifier={isFiltered ? t("workflow.runs.filtered", "filtered") : undefined}
            value={formatSuccessRate(tiles.successRate) ?? ""}
            valueColor="var(--accent-dark-green)"
          >
            <span className="text-[11px] font-medium text-[var(--text-disabled)] tabular-nums">
              {t("workflow.runs.finishedCount", "{{count}} finished", { count: tiles.sampleSize })}
            </span>
          </StatTile>
        ) : (
          <GhostTile label={t("workflow.runs.successRate", "Success rate")} detail={t("workflow.runs.noFinishedRunsYet", "no finished runs yet")} />
        )}
        {tiles.medianDurationMs != null ? (
          <StatTile
            label={t("workflow.runs.medianDuration", "Median duration")}
            qualifier={isFiltered ? t("workflow.runs.filtered", "filtered") : undefined}
            value={formatDurationMs(tiles.medianDurationMs)}
          >
            <span className="text-[11px] font-medium text-[var(--text-disabled)] tabular-nums">
              {tiles.p95DurationMs != null
                ? t("workflow.runs.p95Value", "p95 · {{duration}}", {
                    duration: formatDurationMs(tiles.p95DurationMs),
                  })
                : t("workflow.runs.p95Pending", "p95 pending")}
            </span>
          </StatTile>
        ) : (
          <GhostTile label={t("workflow.runs.medianDuration", "Median duration")} detail={t("workflow.runs.noTimingsRecorded", "no timings recorded")} />
        )}
        <StatTile
          label={t("workflow.runs.needsAttention", "Needs attention")}
          qualifier={isFiltered ? t("workflow.runs.filtered", "filtered") : undefined}
          value={String(tiles.needsAttention)}
          valueColor={tiles.needsAttention > 0 ? "var(--accent-dark-yellow)" : undefined}
        >
          <span className="text-[11px] font-medium text-[var(--text-disabled)]">
            {t("workflow.runs.waitingOnApproval", "waiting on approval")}
          </span>
        </StatTile>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={filter.query}
          onValueChange={(query) => setFilter((prev) => ({ ...prev, query }))}
          placeholder={t("workflow.runs.searchPlaceholder", "Search runs by id or person…")}
          aria-label={t("workflow.runs.searchRuns", "Search runs")}
          className="w-[240px]"
        />
        <Select
          value={filter.status}
          onValueChange={(value) =>
            setFilter((prev) => ({ ...prev, status: value as RunsFilter["status"] }))
          }
        >
          <SelectTrigger size="sm" aria-label={t("runs.filterByStatus", "Filter by status")} className="w-auto min-w-[120px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("workflow.runs.statusAll", "Status: All")}</SelectItem>
            {STATUS_OPTIONS.map((status) => (
              <SelectItem key={status} value={status}>
                {runStatusChip(status).label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filter.trigger}
          onValueChange={(value) =>
            setFilter((prev) => ({ ...prev, trigger: value as RunsFilter["trigger"] }))
          }
        >
          <SelectTrigger size="sm" aria-label={t("runs.filterByTrigger", "Filter by trigger")} className="w-auto min-w-[116px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("workflow.runs.triggerAll", "Trigger: All")}</SelectItem>
            {triggerOptions.map((trigger) => (
              <SelectItem key={trigger} value={trigger}>
                {triggerLabel(trigger)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={filter.range}
          onValueChange={(value) =>
            setFilter((prev) => ({ ...prev, range: value as RunsFilter["range"] }))
          }
        >
          <SelectTrigger size="sm" aria-label={t("runs.filterByRange", "Filter by date range")} className="w-auto min-w-[128px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(RANGE_KEYS) as RunsFilter["range"][]).map((range) => (
              <SelectItem key={range} value={range}>
                {t(RANGE_KEYS[range], RANGE_FALLBACKS[range])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isFiltered ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setFilter(DEFAULT_RUNS_FILTER)}
            className="rounded-[8px] px-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            {t("common.clear", "Clear")}
          </Button>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          role="status"
          surface="dashed"
          icon={<ListX />}
          title={t("workflow.runs.noRunsMatchFilters", "No runs match these filters.")}
          actions={
            <Button variant="outline" size="sm" onClick={() => setFilter(DEFAULT_RUNS_FILTER)}>
              {t("workflow.runs.clearFilters", "Clear filters")}
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-[10px] border border-solid border-[var(--border-subtle)]">
          <div
            className={`${RUNS_GRID} border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-tertiary)] py-2 text-[11px] font-semibold tracking-wide text-[var(--text-disabled)]`}
          >
            <span>{t("workflow.runs.colStatus", "Status")}</span>
            <span>{t("workflow.runs.colRun", "Run")}</span>
            <span>{t("workflow.runs.colTrigger", "Trigger")}</span>
            <span>{t("workflow.runs.colDuration", "Duration")}</span>
            <span>{t("workflow.runs.colCost", "Cost")}</span>
            <span>{t("workflow.runs.colStarted", "Started")}</span>
            <span>{t("workflow.runs.colBy", "By")}</span>
            <span aria-hidden />
          </div>
          {filtered.map((run) => (
            <RunRow
              key={run.id}
              run={run}
              currentUserId={currentUserId}
              onOpen={onOpenRun}
              onCancel={onCancelRun}
              cancelling={cancellingRunId === run.id}
              onRetry={onRetryRun}
              retrying={retrying}
            />
          ))}
        </div>
      )}
    </div>
  );
}
