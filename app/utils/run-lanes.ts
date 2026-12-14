
import type { RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";

type LaneSegment = {
  fromMs: number;
  toMs: number;
  startPct: number;
  endPct: number;
  compressed: boolean;
};

export type LaneScale = {
  segments: LaneSegment[];
  startMs: number;
  endMs: number;
  totalMs: number;
  waitingMs: number;
  machineMs: number;
};

const COMPRESSED_SHARE_PCT = 12;
const COMPRESS_MIN_MS = 10_000;
const COMPRESS_RATIO = 3;

export function isWaitingStep(step: Pick<RunStepDetail, "nodeType">): boolean {
  return step.nodeType === "checkpoint";
}

type Interval = { fromMs: number; toMs: number; waiting: boolean };

function stepEndMs(step: RunStepDetail, openEndMs: number | null): number {
  const from = step.startedAt as number;
  if (step.completedAt != null) return step.completedAt;
  const open = step.status === "running" || step.status === "waiting";
  return open && openEndMs != null ? Math.max(openEndMs, from) : from;
}

function timeline(
  steps: readonly RunStepDetail[],
  startMs: number,
  endMs: number,
  openEndMs: number | null,
): Interval[] {
  const spans = steps
    .filter((s) => s.startedAt != null)
    .map((s) => ({
      fromMs: s.startedAt as number,
      toMs: stepEndMs(s, openEndMs),
      waiting: isWaitingStep(s),
    }))
    .sort((a, b) => a.fromMs - b.fromMs || a.toMs - b.toMs);

  const out: Interval[] = [];
  let cursor = startMs;
  for (const span of spans) {
    if (span.fromMs > cursor) out.push({ fromMs: cursor, toMs: span.fromMs, waiting: true });
    const from = Math.max(span.fromMs, cursor);
    if (span.toMs > from) {
      const last = out[out.length - 1];
      if (last && last.waiting === span.waiting && last.toMs >= from) {
        last.toMs = Math.max(last.toMs, span.toMs);
      } else {
        out.push({ fromMs: from, toMs: span.toMs, waiting: span.waiting });
      }
      cursor = Math.max(cursor, span.toMs);
    }
  }
  if (cursor < endMs) out.push({ fromMs: cursor, toMs: endMs, waiting: true });
  return out.filter((i) => i.toMs > i.fromMs);
}

export function buildLaneScale(
  steps: readonly RunStepDetail[],
  runStartMs: number | null,
  runEndMs: number | null,
  openEndMs: number | null = null,
): LaneScale | null {
  const starts = steps.map((s) => s.startedAt).filter((v): v is number => v != null);
  const ends = steps.filter((s) => s.startedAt != null).map((s) => stepEndMs(s, openEndMs));
  const startMs = runStartMs ?? (starts.length ? Math.min(...starts) : null);
  const endMs = runEndMs ?? openEndMs ?? (ends.length ? Math.max(...ends) : null);
  if (startMs == null || endMs == null || endMs <= startMs) return null;

  const intervals = timeline(steps, startMs, endMs, openEndMs);
  const machineMs = intervals.reduce((n, i) => (i.waiting ? n : n + (i.toMs - i.fromMs)), 0);

  const compressible = (i: Interval) =>
    i.waiting && i.toMs - i.fromMs >= COMPRESS_MIN_MS && i.toMs - i.fromMs > machineMs * COMPRESS_RATIO;

  const compressedCount = intervals.filter(compressible).length;
  const sharePct = Math.min(COMPRESSED_SHARE_PCT, compressedCount > 0 ? 48 / compressedCount : 0);
  const reservedPct = compressedCount * sharePct;
  const liveMs = intervals.reduce((n, i) => (compressible(i) ? n : n + (i.toMs - i.fromMs)), 0);

  let cursorPct = 0;
  const segments: LaneSegment[] = intervals.map((i) => {
    const widthPct = compressible(i)
      ? sharePct
      : liveMs > 0
        ? ((i.toMs - i.fromMs) / liveMs) * (100 - reservedPct)
        : 0;
    const seg: LaneSegment = {
      fromMs: i.fromMs,
      toMs: i.toMs,
      startPct: cursorPct,
      endPct: cursorPct + widthPct,
      compressed: compressible(i),
    };
    cursorPct += widthPct;
    return seg;
  });

  return {
    segments,
    startMs,
    endMs,
    totalMs: endMs - startMs,
    waitingMs: intervals.reduce((n, i) => (i.waiting ? n + (i.toMs - i.fromMs) : n), 0),
    machineMs,
  };
}

export function projectMs(scale: LaneScale, ms: number): number {
  if (ms <= scale.startMs) return 0;
  if (ms >= scale.endMs) return 100;
  for (const seg of scale.segments) {
    if (ms >= seg.fromMs && ms <= seg.toMs) {
      const span = seg.toMs - seg.fromMs;
      const t = span > 0 ? (ms - seg.fromMs) / span : 0;
      return seg.startPct + t * (seg.endPct - seg.startPct);
    }
  }
  return 100;
}

const AXIS_STEPS_MS = [
  1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1_000, 2_000, 5_000, 10_000, 15_000, 30_000, 60_000,
  120_000, 300_000, 600_000, 900_000, 1_800_000, 3_600_000, 7_200_000, 21_600_000, 43_200_000,
  86_400_000,
];

export function axisTickStepMs(spanMs: number, maxTicks: number): number {
  for (const step of AXIS_STEPS_MS) {
    if (spanMs / step <= maxTicks) return step;
  }
  return Math.ceil(spanMs / maxTicks / 86_400_000) * 86_400_000;
}

export type AxisTick = { ms: number; pct: number };

export function axisTicks(
  scale: LaneScale,
  { maxTicks = 5, minGapPct = 12 }: { maxTicks?: number; minGapPct?: number } = {},
): AxisTick[] {
  const liveMs = scale.segments.reduce(
    (n, seg) => (seg.compressed ? n : n + (seg.toMs - seg.fromMs)),
    0,
  );
  const step = axisTickStepMs(liveMs > 0 ? liveMs : scale.totalMs, maxTicks);

  const ticks: AxisTick[] = [];
  let lastPct = 0;
  for (const seg of scale.segments) {
    if (seg.compressed) continue;
    const to = seg.toMs - scale.startMs;
    const first = Math.ceil((seg.fromMs - scale.startMs) / step) * step;
    for (let ms = first; ms <= to; ms += step) {
      if (ms <= 0 || ms >= scale.totalMs) continue;
      const pct = projectMs(scale, scale.startMs + ms);
      if (pct - lastPct < minGapPct || 100 - pct < minGapPct) continue;
      ticks.push({ ms, pct });
      lastPct = pct;
    }
  }
  return ticks;
}

export type LaneBar = { leftPct: number; widthPct: number };

export function laneBar(
  scale: LaneScale,
  step: RunStepDetail,
  openEndMs: number | null = null,
): LaneBar | null {
  if (step.startedAt == null) return null;
  const left = projectMs(scale, step.startedAt);
  const right = projectMs(scale, stepEndMs(step, openEndMs));
  return { leftPct: left, widthPct: Math.max(right - left, 0.4) };
}

export function laneSpanBar(
  scale: LaneScale,
  steps: readonly RunStepDetail[],
  openEndMs: number | null = null,
): LaneBar | null {
  const timed = steps.filter((s) => s.startedAt != null);
  if (timed.length === 0) return null;
  const left = projectMs(scale, Math.min(...timed.map((s) => s.startedAt as number)));
  const right = projectMs(scale, Math.max(...timed.map((s) => stepEndMs(s, openEndMs))));
  return { leftPct: left, widthPct: Math.max(right - left, 0.4) };
}

export const LANE_LABEL_INSET_PX = 10;
export const LANE_LABEL_GAP_PX = 8;

export type LaneLabelPlacement = {
  side: "inside" | "after" | "before";
  maxWidthPx: number | null;
};

export function laneLabelPlacement({
  bar,
  trackPx,
  labelPx,
  minBarPx = 0,
}: {
  bar: LaneBar;
  trackPx: number;
  labelPx: number;
  minBarPx?: number;
}): LaneLabelPlacement {
  if (trackPx <= 0 || labelPx <= 0) {
    if (bar.widthPct >= 30) return { side: "inside", maxWidthPx: null };
    return {
      side: bar.leftPct + bar.widthPct <= 65 ? "after" : "before",
      maxWidthPx: null,
    };
  }

  const leftPx = (trackPx * bar.leftPct) / 100;
  const barPx = Math.max((trackPx * bar.widthPct) / 100, minBarPx);
  const rooms = {
    inside: barPx - 2 * LANE_LABEL_INSET_PX,
    after: trackPx - (leftPx + barPx) - LANE_LABEL_GAP_PX,
    before: leftPx - LANE_LABEL_GAP_PX,
  };

  for (const side of ["inside", "after", "before"] as const) {
    if (labelPx <= rooms[side]) return { side, maxWidthPx: null };
  }
  const side = (["inside", "after", "before"] as const).reduce((best, next) =>
    rooms[next] > rooms[best] ? next : best,
  );
  return { side, maxWidthPx: Math.max(0, Math.floor(rooms[side])) };
}

export function concurrentCohorts(steps: readonly RunStepDetail[]): string[][] {
  const timed = steps
    .filter((s) => s.startedAt != null)
    .sort((a, b) => (a.startedAt as number) - (b.startedAt as number));

  const cohorts: string[][] = [];
  let current: RunStepDetail[] = [];
  let coverUntil = -Infinity;

  for (const step of timed) {
    const from = step.startedAt as number;
    const to = step.completedAt ?? from;
    if (current.length > 0 && from < coverUntil) {
      current.push(step);
      coverUntil = Math.max(coverUntil, to);
      continue;
    }
    if (current.length > 1) cohorts.push(current.map((s) => s.id));
    current = [step];
    coverUntil = to;
  }
  if (current.length > 1) cohorts.push(current.map((s) => s.id));
  return cohorts;
}

export type LaneRow = {
  step: RunStepDetail;
  depth: number;
  rail: "none" | "concurrent" | "iteration";
  loopNodeId?: string;
};

function loopGroupKey(step: RunStepDetail): string | null {
  return step.loopIndex == null ? null : step.nodeId;
}

export function laneRows(
  steps: readonly RunStepDetail[],
  expanded: ReadonlySet<string>,
): LaneRow[] {
  const concurrent = new Set(concurrentCohorts(steps).flat());
  const seenLoops = new Set<string>();
  const rows: LaneRow[] = [];

  for (const step of steps) {
    const loopKey = loopGroupKey(step);
    if (loopKey != null) {
      if (!seenLoops.has(loopKey)) {
        seenLoops.add(loopKey);
        rows.push({ step, depth: 0, rail: "none", loopNodeId: loopKey });
      }
      if (expanded.has(loopKey)) {
        rows.push({ step, depth: 1, rail: "iteration" });
      }
      continue;
    }
    rows.push({
      step,
      depth: concurrent.has(step.id) ? 1 : 0,
      rail: concurrent.has(step.id) ? "concurrent" : "none",
    });
  }
  return rows;
}

const STATUS_SEVERITY: Record<WorkflowRunStatus, number> = {
  failed: 6,
  rejected: 5,
  cancelled: 4,
  waiting: 3,
  running: 2,
  pending: 1,
  succeeded: 0,
};

export function worstStatus(statuses: readonly WorkflowRunStatus[]): WorkflowRunStatus {
  let worst: WorkflowRunStatus = "succeeded";
  for (const status of statuses) {
    if ((STATUS_SEVERITY[status] ?? 0) > (STATUS_SEVERITY[worst] ?? 0)) worst = status;
  }
  return worst;
}

export function loopIterations(
  steps: readonly RunStepDetail[],
  nodeId: string,
): RunStepDetail[] {
  return steps
    .filter((s) => s.nodeId === nodeId && s.loopIndex != null)
    .sort((a, b) => (a.loopIndex ?? 0) - (b.loopIndex ?? 0));
}
