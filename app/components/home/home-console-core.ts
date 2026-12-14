/**
 * Pure logic for the console + rail Home (design: ai/FE/home-console-rail-design.md).
 * React-free so vitest covers it directly; the loader and components build on it.
 */
import type {
  DeltaDirection,
  DeltaTone,
} from "~/components/ui/molecules/delta-pill";
import { triggerSummary } from "~/components/workflow/workflow-card-logic";
import type { ToolConnectionEntry } from "~/lib/agents.server";
import type {
  RunSeries,
  RunSeriesBucket,
  RunSummary,
} from "~/lib/workflows.mappers";

import type { HomeWorkflowCard } from "./home-core";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// ─────────────────────────────────────────────────────────────────────────────
// Activity window (design §4.2)
// ─────────────────────────────────────────────────────────────────────────────

/** The presets, plus `last`: from the viewer's previous visit to now. */
export type ConsoleWindow = "last" | "1h" | "6h" | "24h" | "7d";

export const CONSOLE_WINDOWS: readonly ConsoleWindow[] = [
  "1h",
  "6h",
  "24h",
  "7d",
];

/** The default when there is no previous visit to start from. */
type PresetWindow = Exclude<ConsoleWindow, "last">;

export const DEFAULT_CONSOLE_WINDOW: PresetWindow = "6h";

const WINDOW_SPAN_MS: Record<PresetWindow, number> = {
  "1h": HOUR_MS,
  "6h": 6 * HOUR_MS,
  "24h": DAY_MS,
  "7d": 7 * DAY_MS,
};

/** The longest window there is; an older last visit starts here instead. */
const MAX_WINDOW_MS = WINDOW_SPAN_MS["7d"];

/**
 * `?window=` value. Absent or unknown, it is `last` when there is a previous
 * visit to start from, else the 6h preset.
 */
export function parseConsoleWindow(
  raw: string | null | undefined,
  lastVisitMs: number | null = null,
): ConsoleWindow {
  const preset = CONSOLE_WINDOWS.find((w) => w === raw);
  if (preset) return preset;
  return lastVisitMs != null ? "last" : DEFAULT_CONSOLE_WINDOW;
}

export function consoleWindowRange(
  window: ConsoleWindow,
  now: number,
  lastVisitMs: number | null = null,
): { fromMs: number; toMs: number } {
  if (window === "last" && lastVisitMs != null) {
    return { fromMs: Math.max(lastVisitMs, now - MAX_WINDOW_MS), toMs: now };
  }
  return { fromMs: now - WINDOW_SPAN_MS[window === "last" ? DEFAULT_CONSOLE_WINDOW : window], toMs: now };
}

// ─────────────────────────────────────────────────────────────────────────────
// Last visit
// ─────────────────────────────────────────────────────────────────────────────

/** A gap longer than this between two Home loads starts a new visit. */
export const VISIT_GAP_MS = 30 * MINUTE_MS;

/**
 * Per browser, per user. `seen` is the latest Home load; `since` is when the
 * visit before this one ended, null until there has been one.
 */
export type HomeVisit = { userId: string; seen: number; since: number | null };

/**
 * The visit record after a Home load at `now`. Loads closer together than
 * VISIT_GAP_MS are one visit, so reloading never moves `since`.
 */
export function nextHomeVisit(prev: HomeVisit | null, userId: string, now: number): HomeVisit {
  if (!prev || prev.userId !== userId) return { userId, seen: now, since: null };
  const since = now - prev.seen > VISIT_GAP_MS ? prev.seen : prev.since;
  return { userId, seen: now, since };
}

/** The run fields the lanes read; the loader ships only these. */
export type LaneRun = Pick<
  RunSummary,
  | "id"
  | "workflowId"
  | "workflowName"
  | "status"
  | "createdAt"
  | "startedAt"
  | "completedAt"
>;

export function laneRun(run: RunSummary): LaneRun {
  return {
    id: run.id,
    workflowId: run.workflowId,
    workflowName: run.workflowName,
    status: run.status,
    createdAt: run.createdAt,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
  };
}

/**
 * The window's runs plus every run still in flight, by id. The window filter
 * is on `created_at`, so a run created before the window and still running
 * would otherwise never get a bar.
 */
export function mergeLaneRuns(
  windowRuns: readonly RunSummary[],
  inFlight: readonly RunSummary[],
): LaneRun[] {
  const seen = new Set(windowRuns.map((run) => run.id));
  return [
    ...windowRuns,
    ...inFlight.filter((run) => !seen.has(run.id)),
  ].map(laneRun);
}

export type ConsoleConnection = Pick<ToolConnectionEntry, "provider" | "connected">;

/** What the Home loader returns for the console; each null is a failed fetch. */
export type HomeConsoleData = {
  window: ConsoleWindow;
  /** When the viewer's previous visit ended; null hides the "Since last visit" segment. */
  lastVisitMs: number | null;
  fromMs: number;
  toMs: number;
  series: RunSeries | null;
  /** `truncated` when the window held more runs than the one page fetched. */
  runs: { items: LaneRun[]; truncated: boolean } | null;
  todaySeries: RunSeries | null;
  orgName: string | null;
  connections: ConsoleConnection[] | null;
  /** False when the attention payload failed, so Needs you reads unavailable, not empty. */
  priorityLoaded: boolean;
  /** False when the workflow list failed, so Automations reads unavailable, not empty. */
  workflowsLoaded: boolean;
};

export type ActivityColumn = {
  startMs: number;
  failed: number;
  waiting: number;
  running: number;
  succeeded: number;
  total: number;
};

/** One stacked column per bucket; cancelled reads as done, so it joins succeeded. */
export function activityColumns(series: RunSeries | null): ActivityColumn[] {
  if (series == null) return [];
  return series.items.map((b) => {
    const failed = b.failed + b.rejected;
    const running = b.running + b.pending;
    const succeeded = b.succeeded + b.cancelled;
    return {
      startMs: b.start,
      failed,
      waiting: b.waiting,
      running,
      succeeded,
      total: failed + b.waiting + running + succeeded,
    };
  });
}

/**
 * Where a bucket's column sits on the lanes' time scale, clipped to the
 * range; null when the bucket lies wholly outside it.
 */
export function columnPlacement(
  startMs: number,
  bucketMs: number,
  range: { fromMs: number; toMs: number },
): { leftPct: number; widthPct: number } | null {
  const span = Math.max(1, range.toMs - range.fromMs);
  const left = Math.max(range.fromMs, startMs);
  const right = Math.min(range.toMs, startMs + bucketMs);
  if (right <= left) return null;
  return {
    leftPct: ((left - range.fromMs) / span) * 100,
    widthPct: ((right - left) / span) * 100,
  };
}

export type LaneBarTone = "done" | "running" | "waiting" | "failed";

export type LaneBar = {
  runId: string;
  tone: LaneBarTone;
  leftPct: number;
  widthPct: number;
  /** Only bars that need the viewer carry text ("Needs you", "Failed"). */
  labelled: boolean;
};

export type RunLane = {
  workflowId: string;
  name: string;
  lastActivityMs: number;
  bars: LaneBar[];
};

export const LANE_CAP = 8;

/** First page of runs the loader fetches for the lanes. */
export const LANE_RUN_PAGE = 100;

const LANE_TONE: Record<RunSummary["status"], LaneBarTone> = {
  succeeded: "done",
  cancelled: "done",
  running: "running",
  pending: "running",
  waiting: "waiting",
  failed: "failed",
  rejected: "failed",
};

/** One lane per workflow, latest activity first; bars are percentages of the range. */
export function buildRunLanes(
  runs: readonly LaneRun[],
  range: { fromMs: number; toMs: number },
  now: number,
): { lanes: RunLane[]; hiddenLaneCount: number } {
  const span = Math.max(1, range.toMs - range.fromMs);
  const clamp = (ms: number) =>
    Math.min(range.toMs, Math.max(range.fromMs, ms));
  const byWorkflow = new Map<
    string,
    { lane: RunLane; starts: Map<string, number> }
  >();

  for (const run of runs) {
    const startMs = run.startedAt ?? run.createdAt;
    const endMs = run.completedAt ?? now;
    // Wholly outside the window: no bar, and no lane of its own.
    if (endMs < range.fromMs || startMs > range.toMs) continue;
    const left = clamp(startMs);
    const right = Math.max(left, clamp(endMs));
    const tone = LANE_TONE[run.status] ?? "done";

    let entry = byWorkflow.get(run.workflowId);
    if (entry == null) {
      entry = {
        lane: {
          workflowId: run.workflowId,
          name: "",
          lastActivityMs: endMs,
          bars: [],
        },
        starts: new Map(),
      };
      byWorkflow.set(run.workflowId, entry);
    }
    const { lane } = entry;
    // Empty when the API omits the name; the component supplies "Untitled workflow".
    if (!lane.name && run.workflowName) lane.name = run.workflowName;
    lane.lastActivityMs = Math.max(lane.lastActivityMs, endMs);
    lane.bars.push({
      runId: run.id,
      tone,
      leftPct: ((left - range.fromMs) / span) * 100,
      widthPct: ((right - left) / span) * 100,
      labelled: tone === "waiting" || tone === "failed",
    });
    entry.starts.set(run.id, startMs);
  }

  const lanes = [...byWorkflow.values()].map(({ lane, starts }) => {
    lane.bars.sort(
      (a, b) => (starts.get(a.runId) ?? 0) - (starts.get(b.runId) ?? 0),
    );
    return lane;
  });
  lanes.sort((a, b) => b.lastActivityMs - a.lastActivityMs);
  return {
    lanes: lanes.slice(0, LANE_CAP),
    hiddenLaneCount: Math.max(0, lanes.length - LANE_CAP),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Today (design §5.2)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Local midnight for `ms`. `tzOffsetMinutes` follows `Date#getTimezoneOffset`
 * (positive west of UTC); null means UTC.
 * shortcut: half-hour offsets fold correctly but hourly buckets straddle their midnight; upgrade if a 30-minute-offset org reports it.
 */
export function localDayStart(
  ms: number,
  tzOffsetMinutes: number | null,
): number {
  const offsetMs = (tzOffsetMinutes ?? 0) * MINUTE_MS;
  return Math.floor((ms - offsetMs) / DAY_MS) * DAY_MS + offsetMs;
}

export type TodayMetricKey = "runs" | "succeeded" | "failed" | "waiting";

/** `value` is a magnitude; `direction` carries the sign. */
export type TodayDelta = {
  direction: DeltaDirection;
  tone: DeltaTone;
  value: number;
  unit: "count" | "points";
};

export type TodayMetric = {
  key: TodayMetricKey;
  value: number;
  delta: TodayDelta | null;
  spark: number[];
};

type Counts = Omit<RunSeriesBucket, "start">;

const ZERO: Counts = {
  total: 0,
  succeeded: 0,
  failed: 0,
  running: 0,
  waiting: 0,
  cancelled: 0,
  rejected: 0,
  pending: 0,
};

function addCounts(into: Counts, b: Counts): void {
  for (const key of Object.keys(ZERO) as (keyof Counts)[]) into[key] += b[key];
}

/** Whole-point success rate among finished runs; null when nothing finished. */
function successRate(c: Counts): number | null {
  const finished = c.succeeded + c.failed + c.rejected + c.cancelled;
  return finished === 0 ? null : (c.succeeded / finished) * 100;
}

function delta(
  diff: number,
  unit: TodayDelta["unit"],
  upTone: DeltaTone,
): TodayDelta {
  if (diff === 0) return { direction: "flat", tone: "neutral", value: 0, unit };
  const downTone: DeltaTone =
    upTone === "good" ? "bad" : upTone === "bad" ? "good" : "neutral";
  return {
    direction: diff > 0 ? "up" : "down",
    tone: diff > 0 ? upTone : downTone,
    value: Math.abs(diff),
    unit,
  };
}

const METRIC_DEFS: {
  key: TodayMetricKey;
  count: (c: Counts) => number;
  upTone: DeltaTone;
}[] = [
  { key: "runs", count: (c) => c.total, upTone: "good" },
  { key: "succeeded", count: (c) => c.succeeded, upTone: "good" },
  { key: "failed", count: (c) => c.failed + c.rejected, upTone: "bad" },
  { key: "waiting", count: (c) => c.waiting, upTone: "neutral" },
];

/** Folds an hourly series into 7 local days; deltas compare with yesterday's same span. */
export function todayMetrics(
  series: RunSeries | null,
  now: number,
  tzOffsetMinutes: number | null,
): TodayMetric[] | null {
  if (series == null) return null;
  const todayStart = localDayStart(now, tzOffsetMinutes);
  const firstDay = todayStart - 6 * DAY_MS;
  const days: Counts[] = Array.from({ length: 7 }, () => ({ ...ZERO }));
  const today: Counts = { ...ZERO };
  const yesterday: Counts = { ...ZERO };

  for (const b of series.items) {
    const index = (localDayStart(b.start, tzOffsetMinutes) - firstDay) / DAY_MS;
    if (index >= 0 && index < 7) addCounts(days[index], b);
    // Only completed buckets on both sides, so a partial hour never meets a full one.
    const end = b.start + series.bucketMs;
    if (b.start >= todayStart && end <= now) addCounts(today, b);
    if (b.start >= todayStart - DAY_MS && end <= now - DAY_MS)
      addCounts(yesterday, b);
  }
  // Coarser than hourly buckets cannot line up "the same span yesterday".
  const comparable = series.bucketMs <= HOUR_MS;

  return METRIC_DEFS.map(({ key, count, upTone }) => {
    let metricDelta: TodayDelta | null;
    if (!comparable) {
      metricDelta = null;
    } else if (key === "succeeded") {
      const rateToday = successRate(today);
      const rateYesterday = successRate(yesterday);
      metricDelta =
        rateToday == null || rateYesterday == null
          ? null
          : delta(Math.round(rateToday - rateYesterday), "points", upTone);
    } else {
      metricDelta = delta(count(today) - count(yesterday), "count", upTone);
    }
    return {
      key,
      value: count(days[6]),
      delta: metricDelta,
      spark: days.map(count),
    };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Automations (design §5.4)
// ─────────────────────────────────────────────────────────────────────────────

export type AutomationRow = {
  workflowId: string;
  name: string;
  iconName: string | null;
  kind: "schedule" | "trigger";
  cadence: string;
};

export const AUTOMATION_CAP = 5;

/** Workflows that run without a person: scheduled first, then by name. */
export function automationRows(workflows: readonly HomeWorkflowCard[]): {
  rows: AutomationRow[];
  total: number;
} {
  const all = workflows.flatMap((w): AutomationRow[] => {
    const kinds = w.triggerKinds.filter((k) => k !== "manual");
    if (kinds.length === 0) return [];
    const schedule = kinds.includes("cron");
    // Summarise only the kind the row is filed under, so a leading "manual" or a
    // webhook listed before the cron never mislabels the cadence.
    const { label } = triggerSummary(
      schedule ? ["cron"] : kinds,
      w.cronExpression,
    );
    return [
      {
        workflowId: w.id,
        name: w.name,
        iconName: w.iconName,
        kind: schedule ? "schedule" : "trigger",
        cadence: label,
      },
    ];
  });
  all.sort(
    (a, b) =>
      Number(b.kind === "schedule") - Number(a.kind === "schedule") ||
      // A pinned collator: the server and a zh-TW browser must sort alike.
      a.name.localeCompare(b.name, "en"),
  );
  return { rows: all.slice(0, AUTOMATION_CAP), total: all.length };
}

// ─────────────────────────────────────────────────────────────────────────────
// Workspace (design §5.1)
// ─────────────────────────────────────────────────────────────────────────────

export type WorkspaceSummary = {
  orgName: string | null;
  connected: number | null;
  total: number | null;
  providers: string[];
};

/** Null counts when connections failed to load, so the rail never reads "0 of 0". */
export function workspaceSummary(
  orgName: string | null,
  connections: readonly ConsoleConnection[] | null,
): WorkspaceSummary {
  if (connections == null)
    return { orgName, connected: null, total: null, providers: [] };
  const providers = connections
    .filter((c) => c.connected)
    .map((c) => c.provider);
  return {
    orgName,
    connected: providers.length,
    total: connections.length,
    providers,
  };
}
