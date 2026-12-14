import { useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { useTranslation } from "react-i18next";
import { Bot, Flag, GitBranch, RotateCw, Wrench } from "lucide-react";

import { RunStatusLegend } from "~/components/audit-logs/run-status-legend";
import { RunStatusPill } from "~/components/runs/run-status-pill";
import {
  TimelineAxisHeader,
  TimelineGrid,
  TimelineLane,
  TimelineNowLine,
  TIMELINE_LANE_H,
  type TimelineMarkSpec,
} from "~/components/audit-logs/timeline";
import { ScrollFade } from "~/components/scroll-fade";
import { Spinner } from "~/components/ui/atoms/spinner";
import type {
  RunEvent,
  RunStepAction,
  RunStepDetail,
  RunSummary,
} from "~/lib/workflows.mappers";
import { useElementWidth } from "~/lib/use-element-width";
import { formatDurationMs, isTerminalRunStatus, stepDisplayName } from "~/lib/workflow-view";
import { formatStartedAt } from "~/utils/audit-logs-format";
import { runDetailPath } from "~/utils/audit-logs-tabs";
import {
  auditEntrySentence,
  entriesByStep,
  runScopedEntries,
  type AuditEntry,
  type AuditSource,
} from "~/utils/run-audit";
import {
  axisTicks,
  buildLaneScale,
  laneBar,
  laneRows,
  laneSpanBar,
  loopIterations,
  projectMs,
  worstStatus,
  type LaneScale,
} from "~/utils/run-lanes";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const MAX_BAND_H = TIMELINE_LANE_H * 5;

const MIN_BAND_H = TIMELINE_LANE_H * 3;

const AXIS_BLOCK_H = 28;

const AXIS_MAX_TICKS = 5;

const LEGEND_BLOCK_H = 23;

const STEP_ICON: Record<string, typeof Bot> = {
  agent: Bot,
  checkpoint: Flag,
  loop: RotateCw,
  condition: GitBranch,
};

function MetaDot() {
  return (
    <span className="text-small text-[var(--text-disabled)]" aria-hidden>
      ·
    </span>
  );
}

const EMPTY_EVENTS: RunEvent[] = [];
const EMPTY_ACTIONS: RunStepAction[] = [];

function markFor(scale: LaneScale, entry: AuditEntry): TimelineMarkSpec {
  return {
    id: entry.id,
    pct: projectMs(scale, entry.atMs),
    tone: entry.tone,
    title: auditEntrySentence(entry),
  };
}

function RunTimelineBand({
  steps,
  source,
  nodeNames,
  scale,
  openEndMs,
  onOpenRun,
}: {
  steps: RunStepDetail[];
  source: AuditSource;
  nodeNames: Map<string, string>;
  scale: LaneScale;
  openEndMs: number | null;
  onOpenRun: () => void;
}) {
  const { t } = useTranslation("common");
  const statusChip = useRunStatusChip();
  const trackRef = useRef<HTMLDivElement>(null);
  const trackPx = useElementWidth(trackRef, 0);
  const ticks = useMemo(() => axisTicks(scale, { maxTicks: AXIS_MAX_TICKS }), [scale]);
  const rows = useMemo(() => laneRows(steps, new Set<string>()), [steps]);
  const byStep = useMemo(() => entriesByStep(source), [source]);
  const runMarks = useMemo(
    () =>
      runScopedEntries(source)
        .filter((entry) => entry.kind !== "enqueued")
        .map((entry) => markFor(scale, entry)),
    [source, scale],
  );
  const inFlight = openEndMs != null;

  return (
    <div className="flex flex-col">
      <TimelineAxisHeader scale={scale} ticks={ticks} marks={runMarks} inFlight={inFlight} />
      <ScrollFade
        className="-mx-3 overflow-y-auto px-3"
        style={{ minHeight: `${MIN_BAND_H}px`, maxHeight: `${MAX_BAND_H}px` }}
        role="group"
        aria-label={t("logs.runTimeline", "Run timeline")}
      >
        <div
          ref={trackRef}
          className="relative border-0 border-b border-solid border-[var(--border-subtle)]"
          style={{ minHeight: `${MIN_BAND_H}px` }}
        >
          <TimelineGrid scale={scale} ticks={ticks} />
          {inFlight ? <TimelineNowLine /> : null}
          {rows.map((row, index) => {
            const { step, loopNodeId } = row;
            const iterations = loopNodeId ? loopIterations(steps, loopNodeId) : [];
            const isLoop = loopNodeId != null;
            const status = isLoop ? worstStatus(iterations.map((s) => s.status)) : step.status;
            const durationMs = isLoop
              ? iterations.reduce((n, s) => n + (s.durationMs ?? 0), 0)
              : step.durationMs;
            const chip = statusChip(status);
            const bar = isLoop
              ? laneSpanBar(scale, iterations, openEndMs)
              : laneBar(scale, step, openEndMs);
            const elapsedMs =
              durationMs == null && openEndMs != null && step.startedAt != null && !isLoop
                ? Math.max(0, openEndMs - step.startedAt)
                : durationMs;
            const duration = formatDurationMs(elapsedMs);
            const name = `${stepDisplayName(step, nodeNames.get(step.nodeId))}${
              isLoop ? ` ${t("logs.timesN", "×{{count}}", { count: iterations.length })}` : ""
            }`;

            const entries = (isLoop ? iterations : [step]).flatMap((s) => byStep.get(s.id) ?? []);
            const calls = entries.filter((entry) => entry.kind === "action");
            const moments = entries.filter((entry) => entry.kind !== "action");
            const callsLabel =
              calls.length > 0
                ? t("logs.nToolCalls", "{{count}} tool calls", { count: calls.length })
                : null;
            const heard = [callsLabel, ...moments.map(auditEntrySentence)].filter(Boolean);

            return (
              <TimelineLane
                key={`${step.id}-${index}`}
                bar={bar}
                chip={chip}
                hatched={step.nodeType === "checkpoint"}
                icon={STEP_ICON[step.nodeType] ?? Wrench}
                name={name}
                trailing={bar == null ? chip.label : duration}
                counts={
                  callsLabel != null
                    ? [
                        {
                          key: "tools",
                          icon: Wrench,
                          value: calls.length,
                          title: `${callsLabel}: ${calls.map((c) => c.label).join(", ")}`,
                        },
                      ]
                    : []
                }
                marks={bar != null ? moments.map((entry) => markFor(scale, entry)) : []}
                trackPx={trackPx}
                ariaLabel={[`${name}, ${chip.label}, ${duration}`, ...heard].join(", ")}
                onClick={onOpenRun}
              />
            );
          })}
        </div>
      </ScrollFade>
    </div>
  );
}

/**
 * A preview of one run above the Run logs lists: the workflow's name, the run
 * number, and its status; a line of facts such as the trigger, step count,
 * duration, and tool calls; and a timeline with a lane per step. The name and
 * the lanes open the run's page.
 */
export function RunTimelinePanel({
  run,
  steps,
  nodeNames,
  loading,
  error,
  pendingTitle = null,
  events = EMPTY_EVENTS,
  actions = EMPTY_ACTIONS,
  nowMs,
  loadedAtMs,
  timeZone,
}: {
  run: RunSummary | null;
  steps: RunStepDetail[];
  nodeNames: Map<string, string>;
  loading: boolean;
  error: string | null;
  pendingTitle?: string | null;
  events?: RunEvent[];
  actions?: RunStepAction[];
  nowMs?: number;
  loadedAtMs: number;
  timeZone: string;
}) {
  const { t, i18n } = useTranslation("common");
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const inFlight = run != null && run.completedAt == null && !isTerminalRunStatus(run.status);
  const [readAt, setReadAt] = useState(loadedAtMs);
  const [stampedSteps, setStampedSteps] = useState(steps);
  if (stampedSteps !== steps) {
    setStampedSteps(steps);
    setReadAt(Date.now());
  }
  const openEndMs = inFlight ? (nowMs ?? readAt) : null;

  const scale = useMemo(
    () => buildLaneScale(steps, run?.startedAt ?? null, run?.completedAt ?? null, openEndMs),
    [steps, run?.startedAt, run?.completedAt, openEndMs],
  );

  const source = useMemo<AuditSource>(
    () => ({
      steps,
      events,
      actions,
      createdBy: run?.createdBy ?? "",
      createdByName: run?.createdByName ?? null,
    }),
    [steps, events, actions, run?.createdBy, run?.createdByName],
  );
  const tallies = useMemo(() => {
    const decisions = events.filter((e) => e.kind === "checkpoint_decision").length;
    const failedAttempts = events.filter((e) => e.kind === "step_attempt_failed").length;
    return { toolCalls: actions.length, decisions, failedAttempts };
  }, [events, actions]);

  const metaBase = "whitespace-nowrap text-small font-medium leading-4";
  const metaClass = `${metaBase} text-[var(--text-secondary)]`;

  const workflowName =
    run?.workflowName ?? (run ? t("logs.untitledWorkflow", "Untitled workflow") : null);
  const openRun = () => {
    if (run != null) navigate(runDetailPath(run.id, searchParams));
  };

  return (
    <div className="flex shrink-0 flex-col gap-2 px-5 pb-3 pt-4">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex items-center justify-between gap-3">
          {run != null ? (
            <div className="flex min-w-0 items-center gap-2">
              <Tooltip label={workflowName ?? undefined}>
                <Link
                  to={runDetailPath(run.id, searchParams)}
                  className="min-w-0 truncate font-body text-h7 tracking-body text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  {workflowName}
                </Link>
              </Tooltip>
              <span className="shrink-0 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                {t("workflow.runNumber", "run #{{n}}", { n: run.runNumber })}
              </span>
            </div>
          ) : (
            <Tooltip label={pendingTitle ?? undefined}>
              <h2
                className="min-w-0 truncate font-body text-h7 tracking-body text-[var(--text-secondary)]"
              >
                {pendingTitle ?? t("logs.noRuns", "No runs")}
              </h2>
            </Tooltip>
          )}
          {run != null ? <RunStatusPill status={run.status} /> : null}
        </div>
        {run != null ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className={metaClass}>{run.triggerType}</span>
            <MetaDot />
            <span className={metaClass}>
              {t("logs.nSteps", "{{count}} steps", { count: run.nodeCount })}
            </span>
            <MetaDot />
            <span className={`${metaClass} tabular-nums`}>{formatDurationMs(run.durationMs)}</span>
            {tallies.toolCalls > 0 ? (
              <>
                <MetaDot />
                <span className={metaClass}>
                  {t("logs.nToolCalls", "{{count}} tool calls", { count: tallies.toolCalls })}
                </span>
              </>
            ) : null}
            {tallies.decisions > 0 ? (
              <>
                <MetaDot />
                <span className={metaClass}>
                  {t("logs.nDecisions", "{{count}} decisions", { count: tallies.decisions })}
                </span>
              </>
            ) : null}
            {tallies.failedAttempts > 0 ? (
              <>
                <MetaDot />
                <span className={`${metaBase} text-[var(--accent-red)]`}>
                  {t("logs.nFailedAttempts", "{{count}} failed attempts", {
                    count: tallies.failedAttempts,
                  })}
                </span>
              </>
            ) : null}
            <MetaDot />
            <time className={metaClass} dateTime={new Date(run.createdAt).toISOString()}>
              {t("logs.startedAt", "Started {{when}}", {
                when: formatStartedAt(
                  new Date(run.createdAt).toISOString(),
                  loadedAtMs,
                  timeZone,
                  i18n.language,
                ),
              })}
            </time>
          </div>
        ) : null}
      </div>

      {run == null || loading || error != null || scale == null || steps.length === 0 ? (
        <div
          className="flex items-center justify-center gap-2"
          style={{ height: `${MIN_BAND_H + AXIS_BLOCK_H + LEGEND_BLOCK_H}px` }}
        >
          {loading && error == null && (run != null || pendingTitle != null) ? (
            <Spinner className="text-[var(--text-muted)]" />
          ) : null}
          <p className="text-small text-[var(--text-secondary)]" aria-live="polite">
            {run == null
              ? loading && pendingTitle != null
                ? t("logs.loadingRunEllipsis", "Loading the latest run…")
                : error != null
                  ? error
                  : t("logs.noRunToDisplay", "No run to display.")
              : error != null
                ? error
                : loading
                  ? t("logs.loadingStepsEllipsis", "Loading steps…")
                  : t("logs.noTimedSteps", "This run recorded no step timings.")}
          </p>
        </div>
      ) : (
        <>
          <RunTimelineBand
            steps={steps}
            source={source}
            nodeNames={nodeNames}
            scale={scale}
            openEndMs={openEndMs}
            onOpenRun={openRun}
          />
          <RunStatusLegend marks={events.some((e) => e.kind !== "run_enqueued")} />
        </>
      )}
    </div>
  );
}
