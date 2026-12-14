import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Ban,
  Bot,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Clock,
  Download,
  Flag,
  Gavel,
  GitBranch,
  RotateCw,
  Upload,
  Workflow,
  Wrench,
  Zap,
} from "lucide-react";

import { RunStatusPill } from "~/components/runs/run-status-pill";
import {
  TimelineAxisHeader,
  TimelineBar,
  COMPRESSED_HATCH,
  TimelineGrid,
  TimelineMark,
  TimelineNowLine,
} from "~/components/audit-logs/timeline";
import { ScrollFade } from "~/components/scroll-fade";
import { SCROLL_FADE_INSET_ATTR } from "~/lib/use-scroll-fade";
import { Button } from "~/components/ui/atoms/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import { useElementWidth } from "~/lib/use-element-width";
import type { RunDetail, RunStepAction, RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import {
  formatCost,
  formatDurationMs,
  formatTokenCount,
  isTerminalRunStatus,
  decidedByLabel,
  parseApprovalDecision,
  runStatusChip,
  stepDisplayName,
  type RunStatusChip,
} from "~/lib/workflow-view";
import {
  auditEntrySentence,
  auditRows,
  entriesByStep,
  stepSubtitle,
  type AuditEntry,
  type AuditEntryKind,
  type AuditTone,
} from "~/utils/run-audit";
import {
  axisTicks,
  buildLaneScale,
  laneBar,
  laneSpanBar,
  loopIterations,
  projectMs,
  worstStatus,
  type AxisTick,
  type LaneBar,
  type LaneScale,
} from "~/utils/run-lanes";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const LANES_GRID =
  "grid w-full min-w-[54rem] grid-cols-[1.75rem_minmax(11rem,1fr)_minmax(7rem,0.5fr)_minmax(22rem,1.9fr)] items-center gap-x-3 px-4";

const STEP_ICON: Record<string, typeof Bot> = {
  trigger: Zap,
  agent: Bot,
  checkpoint: Flag,
  loop: RotateCw,
  condition: GitBranch,
  file_upload: Upload,
  file_download: Download,
  sub_workflow: Workflow,
};

const ENTRY_ICON: Record<AuditEntryKind, typeof Bot> = {
  action: Wrench,
  decision: Gavel,
  upload: Upload,
  rerun: RotateCw,
  attempt: AlertTriangle,
  enqueued: Clock,
  cancelled: Ban,
  retried: RotateCw,
};

const TONE_TEXT: Record<AuditTone, string> = {
  neutral: "text-[var(--text-secondary)]",
  warn: "text-[var(--accent-dark-yellow)]",
  error: "text-[var(--accent-red)]",
};

function stepIcon(nodeType: string) {
  return STEP_ICON[nodeType] ?? Wrench;
}

function stepLabel(step: RunStepDetail, nodeNames?: Map<string, string>): string {
  return stepDisplayName(step, nodeNames?.get(step.nodeId));
}

function offsetLabel(scale: LaneScale | null, atMs: number): string {
  if (scale == null) return "-";
  return `+${formatDurationMs(Math.max(atMs - scale.startMs, 0))}`;
}

const AXIS_MAX_TICKS = 4;

type Ruler = { scale: LaneScale; ticks: readonly AxisTick[]; inFlight: boolean };

function TrackCell({
  ruler,
  bleed,
  children,
}: {
  ruler: Ruler;
  bleed: number;
  children?: ReactNode;
}) {
  return (
    <div className="relative flex w-full items-center self-stretch">
      <div className="absolute inset-x-0" style={{ top: -bleed, bottom: -bleed }} aria-hidden>
        <TimelineGrid scale={ruler.scale} ticks={ruler.ticks} />
        {ruler.inFlight ? <TimelineNowLine /> : null}
      </div>
      {children}
    </div>
  );
}

/** A bar's cost in the run's own format; nothing for a step whose cost would read as zero. */
export function stepCost(cost: number | null | undefined): string | null {
  if (cost == null || !(cost > 0)) return null;
  const text = formatCost(cost);
  return /[1-9]/.test(text) ? text : null;
}

/** Tool calls per step id, counted once per run update rather than once per row. */
export function countByStep(actions: readonly RunStepAction[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const a of actions) if (a.stepId != null) counts.set(a.stepId, (counts.get(a.stepId) ?? 0) + 1);
  return counts;
}

/** The tokens several steps used together; null when none of them reported any. */
function sumTokens(steps: readonly RunStepDetail[]): RunStepDetail["tokenUsage"] {
  const used = steps.flatMap((s) => (s.tokenUsage ? [s.tokenUsage] : []));
  if (used.length === 0) return null;
  return {
    promptTokens: used.reduce((n, u) => n + u.promptTokens, 0),
    completionTokens: used.reduce((n, u) => n + u.completionTokens, 0),
  };
}

const READING_GAP_PX = 8;

/**
 * Where a bar's reading goes: after the bar, else before it, else (a bar spanning
 * the track) inside its right end, as on a long parent span.
 */
function readingSide(bar: LaneBar, trackPx: number, chars: number): "after" | "before" | "inside" {
  // shortcut: label width estimated at 7px a character (text-small, tabular digits); measure it if readings start to clip.
  const need = chars * 7 + READING_GAP_PX;
  if (trackPx <= 0) return bar.leftPct + bar.widthPct <= 75 ? "after" : "before";
  if (need <= trackPx * (1 - (bar.leftPct + bar.widthPct) / 100)) return "after";
  if (need <= (trackPx * bar.leftPct) / 100) return "before";
  return "inside";
}

/** A step's duration for its reading; null for one that never ran, so the reading shows no bare dash. */
function readingDuration(ms: number | null | undefined): string | null {
  return ms == null || !Number.isFinite(ms) || ms < 0 ? null : formatDurationMs(ms);
}

/**
 * A step's reading, "6.9s · $0.12": beside its bar, or on its own at the start of
 * the track when it has none. Nothing when there is neither a duration nor a cost.
 */
function StepReading({
  duration,
  cost,
  failed,
  className,
  style,
}: {
  duration: string | null;
  cost: string | null;
  failed: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  if (duration == null && cost == null) return null;
  return (
    <span
      className={cn(
        "whitespace-nowrap font-sans text-small tracking-normal tabular-nums",
        failed ? "text-[var(--accent-red)]" : "text-[var(--text-secondary)]",
        className,
      )}
      style={style}
    >
      {duration}
      {cost != null ? (
        <span className={failed ? undefined : "text-[var(--text-muted)]"}>
          {duration != null ? " · " : ""}
          {cost}
        </span>
      ) : null}
    </span>
  );
}

type StepBarProps = {
  bar: LaneBar;
  chip: RunStatusChip;
  waiting: boolean;
  live: boolean;
  failed: boolean;
  duration: string | null;
  cost: string | null;
  /** The track's width, which decides which side of the bar its reading takes. */
  trackPx: number;
  /** Names the bar's button, which opens `card`. */
  cardLabel: string;
  card: ReactNode;
};

/**
 * A step's bar with its reading beside it and its card on click. Draw it inside a
 * positioned box the height of the bar; the run page and the run view both do.
 */
export function StepBar({ bar, chip, waiting, live, failed, duration, cost, trackPx, cardLabel, card }: StepBarProps) {
  const side = readingSide(bar, trackPx, (duration?.length ?? 0) + (cost ? cost.length + 3 : 0));
  const right = bar.leftPct + bar.widthPct;
  return (
    <>
      <TimelineBar leftPct={bar.leftPct} widthPct={bar.widthPct} chip={chip} hatched={waiting} live={live} />
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={cardLabel}
            className="pointer-events-auto absolute inset-y-0 rounded-[6px] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            style={{ left: `${bar.leftPct}%`, width: `${bar.widthPct}%`, minWidth: 8 }}
          />
        </PopoverTrigger>
        <PopoverContent side="bottom" align="start" className="p-3">
          {card}
        </PopoverContent>
      </Popover>
      <StepReading
        duration={duration}
        cost={cost}
        failed={failed}
        className="pointer-events-none absolute top-1/2 -translate-y-1/2"
        style={
          side === "after"
            ? { left: `calc(${right}% + ${READING_GAP_PX}px)` }
            : side === "before"
              ? { right: `calc(${100 - bar.leftPct}% + ${READING_GAP_PX}px)` }
              : { right: `calc(${100 - right}% + ${READING_GAP_PX}px)` }
        }
      />
    </>
  );
}

function LaneBarCell({ ruler, bar, ...props }: Omit<StepBarProps, "bar"> & { ruler: Ruler; bar: LaneBar | null }) {
  return (
    <TrackCell ruler={ruler} bleed={10}>
      <div className="relative h-[18px] w-full">
        {bar ? (
          <StepBar bar={bar} {...props} />
        ) : (
          // A step with no start time has no place on the axis; its numbers still read at the track's start,
          // clear of the first gridline by the gap a reading keeps from its bar.
          <StepReading
            duration={props.duration}
            cost={props.cost}
            failed={props.failed}
            className="absolute top-1/2 -translate-y-1/2"
            style={{ left: READING_GAP_PX }}
          />
        )}
      </div>
    </TrackCell>
  );
}

/** What clicking a step's bar shows: the step's numbers at a glance, and the way into its full record. */
export function StepCard({
  nodeType,
  name,
  subtitle,
  status,
  started,
  duration,
  cost,
  tokens,
  toolCalls,
  input,
  onOpen,
}: {
  nodeType: string;
  name: string;
  subtitle: string | null;
  status: WorkflowRunStatus;
  started: string;
  duration: string;
  cost: string | null;
  tokens: RunStepDetail["tokenUsage"];
  toolCalls: number;
  input: string | null;
  /** Opens the step's full record; left out where there is no one step to open (a loop's header). */
  onOpen?: () => void;
}) {
  const { t } = useTranslation("common");
  const Icon = stepIcon(nodeType);
  const cells: [string, string][] = [
    [t("logs.duration", "Duration"), duration],
    [t("logs.card.started", "Started"), started],
    [t("logs.card.cost", "Cost"), cost ?? "-"],
    [t("logs.card.tokensIn", "Tokens in"), tokens ? formatTokenCount(tokens.promptTokens) : "-"],
    [t("logs.card.tokensOut", "Tokens out"), tokens ? formatTokenCount(tokens.completionTokens) : "-"],
    [t("logs.card.toolCalls", "Tool calls"), String(toolCalls)],
  ];
  return (
    <div className="flex w-[320px] flex-col gap-3">
      <div className="flex items-start gap-2.5">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
          <Icon className="size-4 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-body font-medium text-[var(--text-primary)]">{name}</span>
          {subtitle != null ? <span className="truncate text-small text-[var(--text-muted)]">{subtitle}</span> : null}
        </div>
        <RunStatusPill status={status} />
      </div>
      <dl className="m-0 grid grid-cols-3 gap-x-3 gap-y-2.5 rounded-[10px] bg-[var(--bg-secondary)] p-3">
        {cells.map(([label, value]) => (
          <div key={label} className="flex min-w-0 flex-col gap-0.5">
            <dt className="truncate text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{label}</dt>
            <dd className="m-0 truncate text-body font-medium tabular-nums text-[var(--text-primary)]">{value}</dd>
          </div>
        ))}
      </dl>
      {input ? (
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
            {t("logs.card.input", "Input")}
          </span>
          <p className="m-0 line-clamp-3 whitespace-pre-wrap break-words text-small text-[var(--text-secondary)]">
            {input}
          </p>
        </div>
      ) : null}
      {onOpen ? (
        <PopoverClose asChild>
          <Button variant="outline" size="sm" onClick={onOpen} className="self-start">
            {t("logs.card.openStep", "Open full details")}
          </Button>
        </PopoverClose>
      ) : null}
    </div>
  );
}

function LaneMarkCell({ ruler, entry }: { ruler: Ruler; entry: AuditEntry }) {
  const pct = projectMs(ruler.scale, entry.atMs);
  return (
    <TrackCell ruler={ruler} bleed={6}>
      <div className="relative h-[22px] w-full">
        <TimelineMark pct={pct} tone={entry.tone} title={auditEntrySentence(entry)} className="top-1/2 -mt-[3.5px]" />
        <span
          className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-[var(--text-muted)]"
          style={pct <= 85 ? { left: `calc(${pct}% + 9px)` } : { right: `calc(${100 - pct}% + 9px)` }}
        >
          {offsetLabel(ruler.scale, entry.atMs)}
        </span>
      </div>
    </TrackCell>
  );
}

function EntryRow({
  entry,
  ruler,
  depth,
  callNumber = null,
  anchorPct = null,
}: {
  entry: AuditEntry;
  ruler: Ruler | null;
  callNumber?: number | null;
  depth: number;
  /** Where the owning step's bar starts: an untimed tool call is listed from there, in order. */
  anchorPct?: number | null;
}) {
  const { t } = useTranslation("common");
  const Icon = ENTRY_ICON[entry.kind];
  return (
    <div
      className={cn(
        "relative min-w-[54rem] border-b border-solid border-[var(--border-subtle)]",
        depth > 0 && "bg-[var(--bg-secondary)]",
      )}
    >
      <div className={cn(LANES_GRID, "relative z-10 py-1.5")}>
        <span aria-hidden />

        <div className="flex min-w-0 items-center" style={{ paddingLeft: depth * 24 }}>
          {depth > 0 ? (
            <span
              className="mr-[11px] self-stretch border-l border-dashed border-[var(--border-subtle)]"
              aria-hidden
            />
          ) : null}
          <Icon
            className={cn("mr-2.5 size-3.5 shrink-0", TONE_TEXT[entry.tone])}
            strokeWidth={2}
            aria-hidden
          />
          <div className="flex min-w-0 flex-col">
            <span
              className={cn(
                "truncate text-small font-medium leading-[1.4]",
                entry.tone === "neutral" ? "text-[var(--text-primary)]" : TONE_TEXT[entry.tone],
              )}
            >
              {entry.label}
            </span>
            {entry.note != null ? (
              <span className="truncate text-[11px] font-medium leading-[14px] text-[var(--text-muted)]">
                {entry.note}
              </span>
            ) : null}
          </div>
        </div>

        <span className="min-w-0 truncate text-small text-[var(--text-secondary)]">
          {entry.actor ?? ""}
        </span>

        {ruler == null ? (
          <span />
        ) : callNumber != null ? (
          <TrackCell ruler={ruler} bleed={6}>
            <div className="relative h-[22px] w-full">
              <span
                className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] tabular-nums text-[var(--text-muted)]"
                style={{ left: `${anchorPct ?? 0}%` }}
              >
                {t("logs.callN", "call {{n}}", { n: callNumber })}
              </span>
            </div>
          </TrackCell>
        ) : (
          <LaneMarkCell ruler={ruler} entry={entry} />
        )}
      </div>
    </div>
  );
}

export function RunAuditTable({
  run,
  nodeNames,
  selectedStepId,
  onSelectStep,
  readAtMs = null,
}: {
  run: RunDetail;
  nodeNames?: Map<string, string>;
  selectedStepId: string | null;
  onSelectStep: (step: RunStepDetail) => void;
  readAtMs?: number | null;
}) {
  const { t } = useTranslation("common");
  const [expandedLoops, setExpandedLoops] = useState<ReadonlySet<string>>(new Set());
  const [expandedSteps, setExpandedSteps] = useState<ReadonlySet<string>>(new Set());
  // Every lane shares the axis's width, so one measurement places every bar's reading.
  const trackRef = useRef<HTMLDivElement>(null);
  const trackPx = useElementWidth(trackRef, 0);

  const openEndMs =
    readAtMs != null && run.completedAt == null && !isTerminalRunStatus(run.status)
      ? readAtMs
      : null;
  const scale = useMemo(
    () => buildLaneScale(run.steps, run.startedAt, run.completedAt, openEndMs),
    [run.steps, run.startedAt, run.completedAt, openEndMs],
  );
  const ruler = useMemo<Ruler | null>(
    () =>
      scale != null
        ? {
            scale,
            ticks: axisTicks(scale, { maxTicks: AXIS_MAX_TICKS, minGapPct: 16 }),
            inFlight: openEndMs != null,
          }
        : null,
    [scale, openEndMs],
  );
  const rows = useMemo(() => auditRows(run, expandedLoops), [run, expandedLoops]);
  const byStep = useMemo(() => entriesByStep(run), [run]);
  const toolCallsByStep = useMemo(() => countByStep(run.actions), [run.actions]);

  const expandableIds = useMemo(() => [...byStep.keys()], [byStep]);
  const allOpen =
    expandableIds.length > 0 && expandableIds.every((id) => expandedSteps.has(id));

  const showsRecords = byStep.size > 0 || rows.some((r) => r.type === "event");
  const showsConcurrency = rows.some((r) => r.type === "step" && r.rail === "concurrent");
  const showsCompression = scale?.segments.some((s) => s.compressed) ?? false;

  const toggleLoop = (nodeId: string) =>
    setExpandedLoops((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });

  const toggleStep = (stepId: string) =>
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) next.delete(stepId);
      else next.add(stepId);
      return next;
    });

  if (run.steps.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 px-6 py-12 text-center">
        <h3 className="text-body font-semibold text-[var(--text-primary)]">
          {t("logs.noStepsYet", "No steps recorded yet")}
        </h3>
        <p className="max-w-[400px] text-small leading-5 text-[var(--text-secondary)]">
          {t("logs.noStepsHint", "Steps appear here as the engine executes them.")}
        </p>
      </div>
    );
  }

  return (
    <ScrollFade className="min-h-0 flex-1 overflow-auto">
      <div
        {...{ [SCROLL_FADE_INSET_ATTR]: "top" }}
        className={cn("sticky top-0 z-20 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]", "min-w-[54rem]")}
      >
        {/* DataTable's header height; the 1px is this header's own bottom border. */}
        <div
          className={cn(
            LANES_GRID,
            "min-h-[calc(var(--table-header-h)-1px)] text-[11px] font-semibold tracking-wide text-[var(--text-muted)]",
          )}
        >
          {expandableIds.length > 0 ? (
            <Tooltip
              label={
                allOpen
                  ? t("logs.collapseAllSteps", "Collapse every step")
                  : t("logs.expandAllSteps", "Expand every step")
              }
            >
              <Button
                variant="secondary"
                size="icon"
                onClick={() =>
                  setExpandedSteps(allOpen ? new Set() : new Set(expandableIds))
                }
                aria-expanded={allOpen}
                aria-label={
                  allOpen
                    ? t("logs.collapseAllSteps", "Collapse every step")
                    : t("logs.expandAllSteps", "Expand every step")
                }
                className="size-6 shrink-0 rounded-[6px] text-[var(--text-muted)] duration-fast ease-out hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.96]"
              >
                {allOpen ? (
                  <ChevronsDownUp className="size-4" strokeWidth={2} aria-hidden />
                ) : (
                  <ChevronsUpDown className="size-4" strokeWidth={2} aria-hidden />
                )}
              </Button>
            </Tooltip>
          ) : (
            <span aria-hidden />
          )}
          <span>{t("logs.step", "Step")}</span>
          <span>{t("logs.status", "Status")}</span>
          {ruler ? (
            <div ref={trackRef}>
              <TimelineAxisHeader
                scale={ruler.scale}
                ticks={ruler.ticks}
                inFlight={ruler.inFlight}
                ruled={false}
              />
            </div>
          ) : (
            // No timeline to draw: the column holds each step's reading, so it is named for it.
            <span>{t("logs.duration", "Duration")}</span>
          )}
        </div>
      </div>

      {rows.map((row) => {
        if (row.type === "event") {
          return <EntryRow key={row.key} entry={row.entry} ruler={ruler} depth={0} />;
        }

        const { step, depth, rail, loopNodeId } = row;
        const iterations = loopNodeId ? loopIterations(run.steps, loopNodeId) : [];
        const isLoopHeader = loopNodeId != null;
        const loopOpen = loopNodeId != null && expandedLoops.has(loopNodeId);
        const Icon = stepIcon(step.nodeType);
        const decision =
          step.nodeType === "checkpoint" ? parseApprovalDecision(step.outputData) : null;
        const decider = decision ? decidedByLabel(decision.decidedBy, run) : null;
        const waiting = step.nodeType === "checkpoint";
        const durationMs = isLoopHeader
          ? iterations.some((s) => s.durationMs != null)
            ? iterations.reduce((n, s) => n + (s.durationMs ?? 0), 0)
            : null
          : (step.durationMs ??
            (openEndMs != null && step.startedAt != null && step.completedAt == null
              ? Math.max(0, openEndMs - step.startedAt)
              : null));
        const rowStatus = isLoopHeader
          ? worstStatus(iterations.map((s) => s.status))
          : step.status;
        const selected = !isLoopHeader && selectedStepId === step.id;

        const entries = isLoopHeader ? [] : (byStep.get(step.id) ?? []);
        const stepOpen = entries.length > 0 && expandedSteps.has(step.id);
        // A loop's header reads the whole loop: its bar, card and reading never mix in one iteration's numbers.
        const rowSteps = isLoopHeader ? iterations : [step];
        const bar =
          ruler == null
            ? null
            : isLoopHeader
              ? laneSpanBar(ruler.scale, iterations, openEndMs)
              : laneBar(ruler.scale, step, openEndMs);
        const cost = stepCost(rowSteps.reduce((n, s) => n + (s.cost ?? 0), 0));
        const starts = rowSteps.flatMap((s) => (s.startedAt == null ? [] : [s.startedAt]));
        const startedAt = starts.length > 0 ? Math.min(...starts) : null;
        const name = stepLabel(step, nodeNames);

        const secondary = isLoopHeader
          ? t("logs.iterationCount", "{{count}} iterations", { count: iterations.length })
          : decision
            ? decider
              ? t("logs.decidedBy", "{{decision}} by {{who}}", {
                  decision: decision.decision,
                  who: decider,
                })
              : decision.decision
            : step.loopIndex != null
              ? t("logs.iterationN", "Iteration {{n}}", { n: step.loopIndex + 1 })
              : stepSubtitle(step, stepLabel(step, nodeNames));

        return (
          <div key={row.key}>
            <div
              className={cn(
                "group/row relative min-w-[54rem] border-b border-solid border-[var(--border-subtle)]",
                "before:pointer-events-none before:absolute before:inset-y-1 before:inset-x-2 before:rounded-[8px] before:bg-[var(--row-hover)] before:opacity-0 before:transition-opacity before:duration-fast before:ease-out hover:before:opacity-100",
                selected && "bg-[var(--bg-tertiary)]",
                rowStatus === "failed" && "bg-[var(--accent-red-tint)]/40",
              )}
            >
              {isLoopHeader ? null : (
                <button
                  type="button"
                  onClick={() => onSelectStep(step)}
                  aria-label={t("logs.openStep", "Open step {{name}}", {
                    name: stepLabel(step, nodeNames),
                  })}
                  aria-current={selected ? "true" : undefined}
                  className="absolute inset-0 z-0 focus:outline-none after:pointer-events-none after:absolute after:inset-y-1 after:inset-x-2 after:rounded-[8px] after:content-[''] focus-visible:after:shadow-[var(--shadow-focus)]"
                />
              )}
              <div className={cn(LANES_GRID, "pointer-events-none relative z-10 py-2.5")}>
                <div className="flex items-center justify-center">
                  {isLoopHeader ? (
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={() => toggleLoop(loopNodeId)}
                      aria-expanded={loopOpen}
                      aria-label={
                        loopOpen
                          ? t("logs.collapseIterations", "Collapse iterations")
                          : t("logs.expandIterations", "Expand iterations")
                      }
                      className="pointer-events-auto size-6 shrink-0 rounded-[6px] text-[var(--text-muted)] duration-fast ease-out hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.96]"
                    >
                      <ChevronDown
                        className={cn("size-4 transition-transform duration-fast ease-out", !loopOpen && "-rotate-90")}
                        strokeWidth={2}
                        aria-hidden
                      />
                    </Button>
                  ) : entries.length > 0 ? (
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={() => toggleStep(step.id)}
                      aria-expanded={stepOpen}
                      aria-label={
                        stepOpen
                          ? t("logs.collapseStepRecords", "Hide what {{name}} recorded", {
                              name: stepLabel(step, nodeNames),
                            })
                          : t("logs.expandStepRecords", "Show what {{name}} recorded", {
                              name: stepLabel(step, nodeNames),
                            })
                      }
                      className="pointer-events-auto size-6 shrink-0 rounded-[6px] text-[var(--text-muted)] duration-fast ease-out hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:scale-[0.96]"
                    >
                      <ChevronDown
                        className={cn("size-4 transition-transform duration-fast ease-out", !stepOpen && "-rotate-90")}
                        strokeWidth={2}
                        aria-hidden
                      />
                    </Button>
                  ) : null}
                </div>

                <div className="flex min-w-0 items-center" style={{ paddingLeft: depth * 24 }}>
                  {depth > 0 ? (
                    <span
                      className={cn(
                        "mr-[11px] self-stretch border-l-2 border-solid",
                        rail === "concurrent"
                          ? "border-[var(--accent-blue)]"
                          : "border-dashed border-[var(--text-disabled)]",
                      )}
                      aria-hidden
                    />
                  ) : null}
                  <div className="mr-2.5 flex size-6 shrink-0 items-center justify-center rounded-[6px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                    <Icon className="size-3.5 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
                  </div>
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-body font-medium leading-[1.4] text-[var(--text-primary)]">
                      {stepLabel(step, nodeNames)}
                    </span>
                    {secondary != null ? (
                      <span className="truncate text-[11px] font-medium leading-[14px] text-[var(--text-muted)]">
                        {secondary}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="flex min-w-0 items-center">
                  <RunStatusPill status={rowStatus} />
                </div>

                {ruler ? (
                  <LaneBarCell
                    ruler={ruler}
                    bar={bar}
                    chip={runStatusChip(rowStatus)}
                    waiting={waiting}
                    live={rowStatus === "running"}
                    failed={rowStatus === "failed"}
                    duration={readingDuration(durationMs)}
                    cost={cost}
                    trackPx={trackPx}
                    cardLabel={t("logs.card.open", "Details for {{name}}", { name })}
                    card={
                      <StepCard
                        nodeType={step.nodeType}
                        name={name}
                        subtitle={secondary}
                        status={rowStatus}
                        started={startedAt != null ? offsetLabel(ruler.scale, startedAt) : "-"}
                        duration={formatDurationMs(durationMs)}
                        cost={cost}
                        tokens={sumTokens(rowSteps)}
                        toolCalls={rowSteps.reduce((n, s) => n + (toolCallsByStep.get(s.id) ?? 0), 0)}
                        input={isLoopHeader ? null : step.inputData}
                        onOpen={isLoopHeader ? undefined : () => onSelectStep(step)}
                      />
                    }
                  />
                ) : (
                  <div className="flex min-w-0 items-center">
                    <StepReading
                      duration={readingDuration(durationMs)}
                      cost={cost}
                      failed={rowStatus === "failed"}
                    />
                  </div>
                )}
              </div>
            </div>

            {stepOpen
              ? entries.map((entry) => (
                  <EntryRow
                    key={entry.id}
                    entry={entry}
                    ruler={ruler}
                    depth={depth + 1}
                    anchorPct={bar?.leftPct ?? null}
                    callNumber={
                      entry.kind === "action"
                        ? entries.filter((e) => e.kind === "action").indexOf(entry) + 1
                        : null
                    }
                  />
                ))
              : null}
          </div>
        );
      })}

      {/* The legend explains marks on the timeline, so it goes when there is no timeline. */}
      {ruler != null && (showsConcurrency || showsRecords || showsCompression) ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3 pl-14 text-[11px] text-[var(--text-disabled)]">
          {showsConcurrency ? (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0 w-4 border-t-2 border-solid border-[var(--accent-blue)]" aria-hidden />
              {t("logs.legendConcurrent", "bars sharing a left edge ran together")}
            </span>
          ) : null}
          {showsRecords ? (
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block size-[7px] rotate-45 rounded-[1.5px] bg-[var(--text-secondary)]"
                aria-hidden
              />
              {t("logs.legendRecord", "a record the audit captured, placed when it happened")}
            </span>
          ) : null}
          {showsCompression ? (
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block h-2.5 w-4 rounded-[3px] border border-solid border-[var(--border-subtle)]"
                style={{ background: COMPRESSED_HATCH }}
                aria-hidden
              />
              {t("logs.legendBreak", "hatched: time waited on a person, compressed to keep the rest legible")}
            </span>
          ) : null}
        </div>
      ) : null}
    </ScrollFade>
  );
}
