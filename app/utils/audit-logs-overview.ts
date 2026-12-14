
import type {
  DeltaDirection,
  DeltaPillProps,
  DeltaTone,
} from "~/components/ui/molecules/delta-pill";
import type { LogStats } from "~/lib/audit-logs.server";
import type { PriorityItem } from "~/lib/priority-types";
import { CHART_MARK, formatDurationMs, runStatusChip, runStatusMark } from "~/lib/workflow-view";
import type {
  OrgRunStats,
  RunSeries,
  RunSummary,
  WorkflowRunRollup,
  WorkflowRunStatus,
  WorkflowTriggerType,
} from "~/lib/workflows.mappers";
import {
  ECHO_STATE_COLORS,
  echoStateFromScore,
  echoStateLabel,
  type EchoState,
} from "~/utils/echo-fsm-colors";
import {
  DEFAULT_LOGS_RANGE,
  rangeParams,
  rangeQuery,
  resolveLogsRange,
  type LogsRange,
} from "~/utils/audit-logs-range";
import {
  compactNumber,
  fallbackTranslate,
  formatPercent,
  type OverviewTranslate,
} from "~/utils/audit-logs-format";
import { auditLogHref } from "~/lib/chat-routes";
import { logsTabPath, runDetailPath, workflowRunsPath } from "~/utils/audit-logs-tabs";
import { averageOrNull } from "~/utils/audit-logs-view";
import {
  failureRate,
  needsAttention,
  pendingCount,
  rollupSections,
} from "~/utils/workflow-rollups";

export const MISSING = "-";

const UNTITLED_WORKFLOW = "Untitled workflow";

const HOT_AGE_MS = 4 * 60 * 60 * 1000;

const STATUS_STRIP_CAP = 20;

const ALIGNMENT_SCALE_MAX = 100;

export type OverviewWindow = LogsRange;

export function resolveOverviewWindow(
  searchParams: URLSearchParams,
  now: number = Date.now(),
  fallbackZone = "UTC",
): OverviewWindow {
  return resolveLogsRange(searchParams, now, DEFAULT_LOGS_RANGE, fallbackZone);
}

export function overviewWindowParams(window: OverviewWindow, tz: string): {
  dateFrom?: string;
  dateTo?: string;
} {
  return rangeQuery(window, tz);
}

type OverviewDrillTab = "chats" | "workflows";

export function overviewDrill(
  tab: OverviewDrillTab,
  params: Record<string, string | number | null | undefined>,
  window: OverviewWindow,
): string {
  const search = new URLSearchParams();
  let path = logsTabPath(tab);
  for (const [key, value] of Object.entries(params)) {
    if (value == null) continue;
    const text = String(value).trim();
    if (!text) continue;
    if (key === "workflow_id") path = workflowRunsPath(text);
    else search.set(key, text);
  }
  for (const [key, value] of Object.entries(rangeParams(window))) search.set(key, value);
  const qs = search.toString();
  return qs ? `${path}?${qs}` : path;
}

export function runDrill(runId: string): string {
  return runDetailPath(runId);
}

export function chatDrill(chatId: string): string {
  return auditLogHref(chatId);
}

export function overviewRunTotals(
  stats: OrgRunStats | null,
  rollups: readonly WorkflowRunRollup[] | null,
): WorkflowRunRollup {
  const sum = (pick: (r: WorkflowRunRollup) => number) =>
    (rollups ?? []).reduce((n, r) => n + pick(r), 0);

  return {
    workflowId: "",
    workflowName: null,
    workflowOpenable: true,
    total: stats?.total ?? sum((r) => r.total),
    succeeded: stats?.succeeded ?? sum((r) => r.succeeded),
    failed: stats?.failed ?? sum((r) => r.failed),
    running: stats?.running ?? sum((r) => r.running),
    waiting: stats?.waiting ?? sum((r) => r.waiting),
    cancelled: stats?.cancelled ?? sum((r) => r.cancelled),
    rejected: stats?.rejected ?? sum((r) => r.rejected),
    pending: stats?.pending ?? sum((r) => r.pending),
    lastRunAt: null,
    medianDurationMs: stats?.medianDurationMs ?? null,
  };
}

/** A run state drawn the way the run timeline draws its bars: the chip's tint with a faint edge. */
function runMarkSegment(status: WorkflowRunStatus): { color: string; edge: string } {
  const mark = runStatusMark(runStatusChip(status), CHART_MARK);
  return { color: mark.fill, edge: mark.edge };
}

function runMarkRow(status: WorkflowRunStatus): { colorVar: string; edge: string } {
  const mark = runStatusMark(runStatusChip(status), CHART_MARK);
  return { colorVar: mark.fill, edge: mark.edge };
}

export type MixRow = {
  key: string;
  label: string;
  count: number;
  colorVar: string;
  /** The faint edge run marks carry; unset for marks drawn flat. */
  edge?: string;
  hatched?: boolean;
  meta: string | null;
  alwaysShow: boolean;
  drill: string | null;
};

function durationText(ms: number | null): string | null {
  if (ms == null) return null;
  const text = formatDurationMs(ms);
  return text === "-" ? null : text;
}

export function runMixRows(
  stats: OrgRunStats | null,
  rollups: readonly WorkflowRunRollup[] | null,
  window?: OverviewWindow,
  t: OverviewTranslate = fallbackTranslate,
): MixRow[] {
  const totals = overviewRunTotals(stats, rollups);
  const rate = failureRate(totals);
  const median = durationText(totals.medianDurationMs);
  const drill = (status: string) =>
    window ? overviewDrill("workflows", { status }, window) : null;

  const rows: MixRow[] = [
    {
      key: "failed",
      label: t("logs.mixFailed", "Failed"),
      count: totals.failed + totals.rejected,
      ...runMarkRow("failed"),
      meta:
        rate == null
          ? null
          : t("logs.mixOfFinished", "{{percent}} of finished", { percent: formatPercent(rate) }),
      alwaysShow: true,
      drill: drill("failed"),
    },
    {
      key: "cancelled",
      label: t("logs.mixCancelled", "Cancelled"),
      count: totals.cancelled,
      ...runMarkRow("cancelled"),
      meta: t("logs.mixByAPerson", "by a person"),
      alwaysShow: false,
      drill: drill("cancelled"),
    },
    {
      key: "waiting",
      label: t("logs.mixWaiting", "Waiting"),
      count: totals.waiting,
      ...runMarkRow("waiting"),
      hatched: true,
      meta: t("logs.mixOpen", "{{count}} open", { count: String(totals.waiting) }),
      alwaysShow: false,
      drill: drill("waiting"),
    },
    {
      key: "running",
      label: t("logs.mixRunning", "Running"),
      count: totals.running + totals.pending,
      ...runMarkRow("running"),
      meta: null,
      alwaysShow: false,
      drill: drill("running"),
    },
    {
      key: "succeeded",
      label: t("logs.mixSucceeded", "Succeeded"),
      count: totals.succeeded,
      ...runMarkRow("succeeded"),
      meta: median == null ? null : t("logs.mixMedian", "median {{duration}}", { duration: median }),
      alwaysShow: true,
      drill: drill("succeeded"),
    },
  ];

  return rows.filter((row) => row.alwaysShow || row.count > 0);
}

export function chatMixRows(
  stats: LogStats | null,
  flaggedCount: number,
  window?: OverviewWindow,
  t: OverviewTranslate = fallbackTranslate,
): MixRow[] {
  const rounds = stats?.totalRounds ?? 0;
  const avg = stats == null ? null : averageOrNull(stats.avgAlignmentScore, rounds);
  const driftRate =
    stats != null && rounds > 0 && Number.isFinite(stats.driftRate) ? stats.driftRate : null;

  const drill = (state: EchoState) =>
    window ? overviewDrill("chats", { state }, window) : null;
  const stateLabel = (state: EchoState) => t(`echo.${state}`, echoStateLabel(state));

  return [
    {
      key: "severeDrift",
      label: stateLabel("severeDrift"),
      count: stats?.severeDriftRounds ?? 0,
      colorVar: ECHO_STATE_COLORS.severeDrift,
      meta:
        driftRate == null
          ? null
          : t("logs.mixRoundsDrifted", "{{percent}} of rounds drifted", {
              percent: formatPercent(driftRate),
            }),
      alwaysShow: true,
      drill: drill("severeDrift"),
    },
    {
      key: "moderateDrift",
      label: stateLabel("moderateDrift"),
      count: stats?.moderateDriftRounds ?? 0,
      colorVar: ECHO_STATE_COLORS.moderateDrift,
      meta: null,
      alwaysShow: true,
      drill: drill("moderateDrift"),
    },
    {
      key: "mildDrift",
      label: stateLabel("mildDrift"),
      count: stats?.mildDriftRounds ?? 0,
      colorVar: ECHO_STATE_COLORS.mildDrift,
      meta: null,
      alwaysShow: true,
      drill: drill("mildDrift"),
    },
    {
      key: "assistantRefusal",
      label: stateLabel("assistantRefusal"),
      count: stats?.refusalRounds ?? 0,
      colorVar: ECHO_STATE_COLORS.assistantRefusal,
      meta: t("logs.mixChatsFlagged", "{{count}} chats flagged", { count: String(flaggedCount) }),
      alwaysShow: true,
      drill: drill("assistantRefusal"),
    },
    {
      key: "stable",
      label: stateLabel("stable"),
      count: stats?.stableRounds ?? 0,
      colorVar: ECHO_STATE_COLORS.stable,
      meta: avg == null ? null : t("logs.mixAvgScore", "avg score {{score}}", { score: avg.toFixed(1) }),
      alwaysShow: true,
      drill: drill("stable"),
    },
  ];
}

const TRIGGER_LABELS: Record<WorkflowTriggerType, string> = {
  api: "API",
  cron: "Schedule",
  webhook: "Webhook",
  manual: "Manual",
  file_upload: "File upload",
  event: "Event",
};

function triggerLabel(type: WorkflowTriggerType, t: OverviewTranslate): string | null {
  const fallback = TRIGGER_LABELS[type];
  return fallback == null ? null : t(`logs.trigger.${type}`, fallback);
}

function untitledWorkflow(t: OverviewTranslate): string {
  return t("logs.untitledWorkflow", UNTITLED_WORKFLOW);
}

export type WorkflowRankRow = {
  workflowId: string;
  name: string;
  secondary: string | null;
  waitingCount: number;
  statuses: WorkflowRunStatus[];
  rate: number | null;
  total: number;
  segments: VizSegment[];
  section: "attention" | "healthy";
};

export function workflowRankRows(
  rollups: readonly WorkflowRunRollup[] | null,
  orgRuns: readonly RunSummary[],
  t: OverviewTranslate = fallbackTranslate,
): WorkflowRankRow[] {
  const list = rollups ?? [];
  const runsByWorkflow = new Map<string, RunSummary[]>();
  for (const run of orgRuns) {
    const bucket = runsByWorkflow.get(run.workflowId);
    if (bucket) bucket.push(run);
    else runsByWorkflow.set(run.workflowId, [run]);
  }

  const rows: WorkflowRankRow[] = [];
  for (const section of rollupSections(list)) {
    for (const rollup of section.rollups) {
      const runs = [...(runsByWorkflow.get(rollup.workflowId) ?? [])].sort(
        (a, b) => a.createdAt - b.createdAt,
      );
      const newest = runs[runs.length - 1];
      rows.push({
        workflowId: rollup.workflowId,
        name: rollup.workflowName?.trim() || untitledWorkflow(t),
        secondary: newest ? triggerLabel(newest.triggerType, t) : null,
        waitingCount: rollup.waiting,
        statuses: runs.slice(-STATUS_STRIP_CAP).map((run) => run.status),
        rate: failureRate(rollup),
        total: rollup.total,
        segments: rollupSegments(rollup, t),
        section: section.key,
      });
    }
  }
  return rows;
}

export type AgentRankRow = {
  agentId: string;
  name: string;
  sessions: number;
  rounds: number;
  driftRate: number | null;
  avgScore: number | null;
  segments: VizSegment[];
};

export function agentRankRows(
  perAgent: readonly { id: string; name: string; stats: LogStats | null }[],
  t: OverviewTranslate = fallbackTranslate,
): AgentRankRow[] {
  const rows = perAgent.map(({ id, name, stats }): AgentRankRow => {
    const rounds = stats?.totalRounds ?? 0;
    return {
      agentId: id,
      name,
      sessions: stats?.totalChats ?? 0,
      rounds,
      driftRate:
        stats != null && rounds > 0 && Number.isFinite(stats.driftRate) ? stats.driftRate : null,
      avgScore: stats == null ? null : averageOrNull(stats.avgAlignmentScore, rounds),
      segments: agentSegments(stats, t),
    };
  });

  return rows.sort((a, b) => {
    if (a.driftRate == null || b.driftRate == null) {
      if (a.driftRate === b.driftRate) return b.rounds - a.rounds || a.name.localeCompare(b.name);
      return a.driftRate == null ? 1 : -1;
    }
    if (a.driftRate !== b.driftRate) return b.driftRate - a.driftRate;
    return b.rounds - a.rounds || a.name.localeCompare(b.name);
  });
}

const DRIFT_RATE_ALARM = 0.2;

type RankedSplit<Row> = { problems: Row[]; clean: number };

export function workflowProblems(rows: readonly WorkflowRankRow[]): RankedSplit<WorkflowRankRow> {
  const problems = rows.filter((row) => row.section === "attention");
  return { problems, clean: rows.length - problems.length };
}

export function agentProblems(rows: readonly AgentRankRow[]): RankedSplit<AgentRankRow> {
  const problems = rows.filter(
    (row) =>
      (row.rounds > 0 && row.driftRate == null) ||
      (row.driftRate != null && row.driftRate >= DRIFT_RATE_ALARM),
  );
  return { problems, clean: rows.length - problems.length };
}

type OverviewState = "attention" | "empty-ever" | "empty-period" | "clear";

type OverviewStateInput = {
  waitingCount: number;
  failingCount: number;
  flaggedCount: number;
  runTotal: number;
  chatTotal: number;
  everActive: boolean | null;
};

export function overviewState(input: OverviewStateInput): OverviewState {
  const { waitingCount, failingCount, flaggedCount, runTotal, chatTotal, everActive } = input;
  if (waitingCount > 0 || failingCount > 0 || flaggedCount > 0) return "attention";
  if (runTotal === 0 && chatTotal === 0) {
    return everActive === false ? "empty-ever" : "empty-period";
  }
  return "clear";
}

export type AttentionKind = "waiting" | "failing" | "flagged";

type AttentionSection = { kind: AttentionKind; rows: AttentionRow[] };

export function presentAttention(
  sections: readonly AttentionSection[],
): AttentionSection[] {
  return sections.filter((section) => section.rows.length > 0);
}

export type VizSegment = {
  key: string;
  label: string;
  count: number;
  color: string;
  edge?: string;
  hatched?: boolean;
};

export function rollupSegments(
  rollup: WorkflowRunRollup,
  t: OverviewTranslate = fallbackTranslate,
): VizSegment[] {
  return [
    {
      key: "failed",
      label: t("logs.mixFailed", "Failed"),
      count: rollup.failed + rollup.rejected,
      ...runMarkSegment("failed"),
    },
    {
      key: "cancelled",
      label: t("logs.mixCancelled", "Cancelled"),
      count: rollup.cancelled,
      ...runMarkSegment("cancelled"),
    },
    {
      key: "waiting",
      label: t("logs.mixWaiting", "Waiting"),
      count: rollup.waiting,
      ...runMarkSegment("waiting"),
      hatched: true,
    },
    {
      key: "running",
      label: t("logs.mixRunning", "Running"),
      count: rollup.running + rollup.pending,
      ...runMarkSegment("running"),
    },
    {
      key: "succeeded",
      label: t("logs.mixSucceeded", "Succeeded"),
      count: rollup.succeeded,
      ...runMarkSegment("succeeded"),
    },
  ];
}

export function agentSegments(
  stats: LogStats | null,
  t: OverviewTranslate = fallbackTranslate,
): VizSegment[] {
  if (stats == null) return [];
  return [
    {
      key: "drift",
      label: t("logs.drift", "Drift"),
      count: stats.driftRounds,
      color: ECHO_STATE_COLORS.mildDrift,
    },
    {
      key: "refusal",
      label: t("logs.segmentRefusal", "Refusal"),
      count: stats.refusalRounds,
      color: ECHO_STATE_COLORS.assistantRefusal,
    },
    {
      key: "stable",
      label: t("logs.stateStable", "Stable"),
      count: stats.stableRounds,
      color: ECHO_STATE_COLORS.stable,
    },
  ];
}

export function periodIsComplete(stats: OrgRunStats | null, loadedCount: number): boolean {
  if (stats == null) return false;
  return stats.total <= loadedCount;
}

export type SeriesColumn = {
  start: number;
  label: string;
  fullLabel: string;
  segments: VizSegment[];
  total: number;
};

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

function columnLabels(
  start: number,
  bucketMs: number,
  timeZone: string,
  t: OverviewTranslate,
  locale: string,
): { label: string; fullLabel: string } {
  const at = new Date(start);
  const fmt = (options: Intl.DateTimeFormatOptions) =>
    at.toLocaleString(locale, { ...options, timeZone });
  if (bucketMs < DAY_MS) {
    const time = fmt({ hour: "2-digit", minute: "2-digit" });
    return {
      label: time,
      fullLabel: `${fmt({ weekday: "short", month: "short", day: "numeric" })}, ${time}`,
    };
  }
  if (bucketMs < 7 * DAY_MS) {
    return {
      label: fmt({ weekday: "short" }),
      fullLabel: fmt({ weekday: "short", month: "short", day: "numeric" }),
    };
  }
  const day = fmt({ month: "short", day: "numeric" });
  return { label: day, fullLabel: t("logs.weekOf", "Week of {{day}}", { day }) };
}

export function seriesColumns(
  series: RunSeries | null,
  timeZone: string,
  t: OverviewTranslate = fallbackTranslate,
  locale = "en-US",
): SeriesColumn[] {
  if (series == null || series.items.length === 0) return [];

  const template = rollupSegments(overviewRunTotals(null, []), t);
  return series.items.map((bucket) => {
    const counts: Record<string, number> = {
      failed: bucket.failed + bucket.rejected,
      cancelled: bucket.cancelled,
      waiting: bucket.waiting,
      running: bucket.running + bucket.pending,
      succeeded: bucket.succeeded,
    };
    const segments = template.map((band) => ({ ...band, count: counts[band.key] ?? 0 }));
    return {
      start: bucket.start,
      ...columnLabels(bucket.start, series.bucketMs, timeZone, t, locale),
      segments,
      total: segments.reduce((n, band) => n + band.count, 0),
    };
  });
}

export function axisLabelStep(columns: number): number {
  if (columns <= 8) return 1;
  if (columns <= 16) return 2;
  if (columns <= 36) return 4;
  return Math.ceil(columns / 8);
}

export type TileViz =
  | { kind: "stack"; segments: VizSegment[] }
  | { kind: "meter"; ratio: number; color: string }
  | { kind: "scale"; ratio: number; color: string }
  | { kind: "distribution"; values: number[] }
  | { kind: "columns"; columns: SeriesColumn[] };

export type OverviewTile = {
  key: string;
  label: string;
  qualifier?: string;
  value: string;
  valueColorVar?: string;
  sub?: string;
  viz?: TileViz;
  delta?: TileDelta;
  drill: string;
};

type TileDelta = Omit<DeltaPillProps, "className">;

type PriorPeriod = {
  stats: OrgRunStats | null;
  rollups: readonly WorkflowRunRollup[] | null;
  chatStats: LogStats | null;
  label: string;
};

type HealthTilesInput = {
  stats: OrgRunStats | null;
  rollups: readonly WorkflowRunRollup[] | null;
  chatStats: LogStats | null;
  durations: readonly number[];
  complete: boolean;
  window: OverviewWindow;
  prior?: PriorPeriod | null;
  t?: OverviewTranslate;
};

const DELTA_FLOOR_RATIO = 0.005;

const DELTA_FLOOR_POINTS = 0.05;

function moveDirection(delta: number, floor: number): DeltaDirection {
  if (!Number.isFinite(delta) || Math.abs(delta) < floor) return "flat";
  return delta > 0 ? "up" : "down";
}

function moveTone(direction: DeltaDirection, goodWhen: "up" | "down" | null): DeltaTone {
  if (direction === "flat" || goodWhen == null) return "neutral";
  return direction === goodWhen ? "good" : "bad";
}

const DELTA_ARIA: Record<
  "up" | "down",
  Record<"percent" | "points", { key: string; fallback: string }>
> = {
  up: {
    percent: { key: "logs.deltaUpPercent", fallback: "up {{magnitude}} percent vs {{comparison}}" },
    points: { key: "logs.deltaUpPoints", fallback: "up {{magnitude}} points vs {{comparison}}" },
  },
  down: {
    percent: {
      key: "logs.deltaDownPercent",
      fallback: "down {{magnitude}} percent vs {{comparison}}",
    },
    points: { key: "logs.deltaDownPoints", fallback: "down {{magnitude}} points vs {{comparison}}" },
  },
};

function pill(
  direction: DeltaDirection,
  magnitude: string,
  unit: "percent" | "points",
  goodWhen: "up" | "down" | null,
  comparison: string,
  t: OverviewTranslate,
): TileDelta {
  const suffix = unit === "percent" ? "%" : t("logs.deltaPointsSuffix", "pts");
  const sign = direction === "up" ? "+" : direction === "down" ? "-" : "";
  const aria = direction === "flat" ? null : DELTA_ARIA[direction][unit];
  return {
    label: aria == null ? `0${suffix}` : `${sign}${magnitude}${suffix}`,
    direction,
    tone: moveTone(direction, goodWhen),
    title: t("logs.deltaVs", "vs {{comparison}}", { comparison }),
    ariaLabel:
      aria == null
        ? t("logs.deltaNoChange", "no change vs {{comparison}}", { comparison })
        : t(aria.key, aria.fallback, { magnitude, comparison }),
  };
}

function countDelta(
  current: number,
  previous: number | null | undefined,
  goodWhen: "up" | "down" | null,
  comparison: string,
  t: OverviewTranslate,
): TileDelta | null {
  if (previous == null || previous <= 0 || !Number.isFinite(current)) return null;
  const ratio = current / previous - 1;
  const direction = moveDirection(ratio, DELTA_FLOOR_RATIO);
  return pill(
    direction,
    String(Math.round(Math.abs(ratio) * 100)),
    "percent",
    goodWhen,
    comparison,
    t,
  );
}

function rateDelta(
  current: number | null,
  previous: number | null,
  goodWhen: "up" | "down" | null,
  comparison: string,
  t: OverviewTranslate,
): TileDelta | null {
  if (current == null || previous == null) return null;
  const points = (current - previous) * 100;
  const direction = moveDirection(points, DELTA_FLOOR_POINTS);
  return pill(direction, String(Math.round(Math.abs(points))), "points", goodWhen, comparison, t);
}

function scoreDelta(
  current: number | null,
  previous: number | null,
  goodWhen: "up" | "down" | null,
  comparison: string,
  t: OverviewTranslate,
): TileDelta | null {
  if (current == null || previous == null) return null;
  const points = current - previous;
  const direction = moveDirection(points, DELTA_FLOOR_POINTS);
  return pill(direction, Math.abs(points).toFixed(1), "points", goodWhen, comparison, t);
}

export function healthTiles(input: HealthTilesInput): OverviewTile[] {
  const { stats, rollups, chatStats, durations, complete, window, prior } = input;
  const t = input.t ?? fallbackTranslate;
  const totals = overviewRunTotals(stats, rollups);
  const finished = Math.max(totals.total - pendingCount(totals), 0);
  const successRate = finished > 0 ? totals.succeeded / finished : null;
  const chats = chatStats?.totalChats ?? 0;
  const rounds = chatStats?.totalRounds ?? 0;
  const avg = chatStats == null ? null : averageOrNull(chatStats.avgAlignmentScore, rounds);
  const avgState: EchoState | null = avg == null ? null : echoStateFromScore(avg);

  const was = prior
    ? (() => {
        const priorTotals = overviewRunTotals(prior.stats, prior.rollups);
        const priorFinished = Math.max(priorTotals.total - pendingCount(priorTotals), 0);
        const priorRounds = prior.chatStats?.totalRounds ?? 0;
        return {
          label: prior.label,
          runs: priorTotals.total,
          successRate: priorFinished > 0 ? priorTotals.succeeded / priorFinished : null,
          medianDurationMs: priorTotals.medianDurationMs,
          chats: prior.chatStats?.totalChats ?? null,
          alignment:
            prior.chatStats == null
              ? null
              : averageOrNull(prior.chatStats.avgAlignmentScore, priorRounds),
        };
      })()
    : null;

  const tiles: OverviewTile[] = [];

  if (totals.total > 0) {
    tiles.push(
      {
        key: "runs",
        label: t("logs.runs", "Runs"),
        value: compactNumber(totals.total),
        sub: t("logs.healthRunsRunning", "{{running}} running", {
          running: compactNumber(totals.running + totals.pending),
        }),
        viz: { kind: "stack", segments: rollupSegments(totals, t) },
        delta: was ? countDelta(totals.total, was.runs, null, was.label, t) ?? undefined : undefined,
        drill: overviewDrill("workflows", {}, window),
      },
      {
        key: "successRate",
        label: t("logs.healthSuccessRate", "Success rate"),
        value: successRate == null ? MISSING : formatPercent(successRate),
        sub: t("logs.healthSucceededOfFinished", "{{succeeded}} of {{finished}} finished", {
          succeeded: compactNumber(totals.succeeded),
          finished: compactNumber(finished),
        }),
        delta: was ? rateDelta(successRate, was.successRate, "up", was.label, t) ?? undefined : undefined,
        viz:
          successRate == null
            ? undefined
            : {
                kind: "meter",
                ratio: successRate,
                ...runMarkSegment("succeeded"),
              },
        drill: overviewDrill("workflows", {}, window),
      },
      {
        key: "medianDuration",
        label: t("logs.healthMedianDuration", "Median duration"),
        value: durationText(totals.medianDurationMs) ?? MISSING,
        sub: t("logs.healthAcrossFinished", "across {{finished}} finished", {
          finished: compactNumber(finished),
        }),
        delta:
          was && totals.medianDurationMs != null
            ? countDelta(totals.medianDurationMs, was.medianDurationMs, "down", was.label, t) ??
              undefined
            : undefined,
        viz:
          complete && durations.length > 0
            ? { kind: "distribution", values: [...durations] }
            : undefined,
        drill: overviewDrill("workflows", {}, window),
      },
    );
  }

  if (chats > 0) {
    tiles.push(
      {
        key: "chats",
        label: t("logs.chats", "Chats"),
        value: compactNumber(chats),
        sub: t("logs.healthRounds", "{{rounds}} rounds", { rounds: compactNumber(rounds) }),
        viz: { kind: "stack", segments: agentSegments(chatStats, t) },
        delta: was ? countDelta(chats, was.chats, null, was.label, t) ?? undefined : undefined,
        drill: overviewDrill("chats", {}, window),
      },
      {
        key: "alignment",
        label: t("logs.alignmentScore", "Alignment score"),
        value: avg == null ? MISSING : avg.toFixed(1),
        valueColorVar: avgState == null ? undefined : ECHO_STATE_COLORS[avgState],
        sub: avgState == null ? undefined : t(`echo.${avgState}`, echoStateLabel(avgState)),
        delta: was ? scoreDelta(avg, was.alignment, "up", was.label, t) ?? undefined : undefined,
        viz:
          avg == null || avgState == null
            ? undefined
            : { kind: "scale", ratio: avg / ALIGNMENT_SCALE_MAX, color: ECHO_STATE_COLORS[avgState] },
        drill: overviewDrill("chats", { sort: "avg_alignment_score", order: "asc" }, window),
      },
    );
  }

  return tiles;
}

export type AttentionRow = {
  id: string;
  title: string;
  secondary: string | null;
  ageLabel: string | null;
  ageMs: number | null;
  trailing: string | null;
  segments: VizSegment[];
  hot: boolean;
  drill: string;
};

export function fmtAge(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return MISSING;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
  }
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest > 0 ? `${days}d ${rest}h` : `${days}d`;
}

export function waitingRows(
  runs: readonly RunSummary[],
  now: number,
  t: OverviewTranslate = fallbackTranslate,
): AttentionRow[] {
  return [...runs]
    .sort((a, b) => (a.startedAt ?? a.createdAt) - (b.startedAt ?? b.createdAt))
    .map((run) => {
      const at = run.startedAt ?? run.createdAt;
      const age = now - at;
      const trigger = triggerLabel(run.triggerType, t);
      const runLabel =
        run.runNumber > 0 ? t("logs.runNumber", "Run {{n}}", { n: String(run.runNumber) }) : null;
      return {
        id: run.id,
        title: run.workflowName?.trim() || untitledWorkflow(t),
        secondary: [trigger, runLabel].filter(Boolean).join(" · ") || null,
        ageLabel: fmtAge(age),
        ageMs: age,
        trailing: null,
        segments: [],
        hot: age > HOT_AGE_MS,
        drill: runDrill(run.id),
      };
    });
}

export function failingRows(
  rollups: readonly WorkflowRunRollup[] | null,
  window: OverviewWindow,
  t: OverviewTranslate = fallbackTranslate,
): AttentionRow[] {
  const attention = (rollups ?? []).filter(needsAttention);
  const section = rollupSections(attention).find((s) => s.key === "attention");
  return (section?.rollups ?? []).map((rollup) => {
    const rate = failureRate(rollup);
    return {
      id: rollup.workflowId,
      title: rollup.workflowName?.trim() || untitledWorkflow(t),
      secondary: t("logs.nRunsCompact", rollup.total === 1 ? "{{n}} run" : "{{n}} runs", {
        n: compactNumber(rollup.total),
        count: rollup.total,
      }),
      ageLabel: null,
      ageMs: null,
      trailing: rate == null ? MISSING : formatPercent(rate),
      segments: rollupSegments(rollup, t),
      hot: false,
      drill: overviewDrill("workflows", { workflow_id: rollup.workflowId }, window),
    };
  });
}

export function flaggedChatRows(
  items: readonly PriorityItem[],
  now: number,
  t: OverviewTranslate = fallbackTranslate,
): AttentionRow[] {
  return items
    .filter((item) => item.kind === "severeDrift" || item.kind === "assistantRefusal")
    .slice()
    .sort((a, b) => b.at - a.at)
    .map((item) => {
      const chatId = item.id.startsWith("chat:") ? item.id.slice("chat:".length) : item.id;
      const age = now - item.at;
      return {
        id: chatId,
        title: item.title,
        secondary: t(`echo.${item.kind}`, echoStateLabel(item.kind as EchoState)),
        ageLabel: fmtAge(age),
        ageMs: age,
        trailing: null,
        segments: [],
        hot: false,
        drill: chatDrill(chatId),
      };
    });
}

export function flaggedChatCount(items: readonly PriorityItem[]): number {
  return items.filter((item) => item.kind === "severeDrift" || item.kind === "assistantRefusal")
    .length;
}
