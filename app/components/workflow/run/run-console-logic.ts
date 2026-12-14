import type { StreamNote } from "~/hooks/use-run-tabs";
import { executionRef, type ExecutionRef } from "~/lib/workflow-executions";
import {
  decidedByLabel,
  formatDurationMs,
  formatTokenCount,
  isTerminalRunStatus,
  parseApprovalDecision,
  stepDisplayName,
} from "~/lib/workflow-view";
import type { RunDetail, RunEvent, RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { tr } from "~/lib/tr";

export type ConsoleLine = {
  id: string;
  ts: number | null;
  kind: "step" | "run" | "governance" | "action" | "stream";
  level: "info" | "warn" | "error";
  nodeId?: string;
  iteration?: number | null;
  text: string;
};

export type ConsoleTab = "all" | "errors" | "governance";

export type ConsoleFilter = {
  tab: ConsoleTab;
  nodeId: string | null;
  query: string;
};

function stepLabel(
  step: Pick<RunStepDetail, "agentName" | "nodeId" | "nodeType">,
  nodeNames?: Map<string, string>,
): string {
  return stepDisplayName(step, nodeNames?.get(step.nodeId));
}

function fallbackLabel(nodeId: string | null, nodeNames?: Map<string, string>): string | null {
  if (nodeId == null) return null;
  return nodeNames?.get(nodeId) ?? null;
}

function iterationTag(loopIndex: number | null): string {
  return loopIndex == null ? "" : ` [it ${loopIndex}]`;
}

function stepTokenTotal(step: RunStepDetail): number | null {
  return step.tokenUsage == null
    ? null
    : step.tokenUsage.promptTokens + step.tokenUsage.completionTokens;
}

const TERMINAL_LEVEL: Partial<Record<WorkflowRunStatus, "warn" | "error">> = {
  failed: "error",
  cancelled: "warn",
  rejected: "warn",
};

/** ts asc, nulls last; ties keep insertion order (native sort is stable). */
function byTsNullsLast(a: ConsoleLine, b: ConsoleLine): number {
  if (a.ts === b.ts) return 0;
  if (a.ts == null) return 1;
  if (b.ts == null) return -1;
  return a.ts - b.ts;
}

/** `approved` / `rejected` out of a checkpoint_decision event's meta; null when malformed. */
function eventDecision(meta: Record<string, unknown>): "approved" | "rejected" | null {
  return meta.decision === "approved" || meta.decision === "rejected" ? meta.decision : null;
}

type StepsByNode = ReadonlyMap<string, readonly RunStepDetail[]>;

/** Every execution of each node, in the order the steps arrived. */
function groupStepsByNode(steps: readonly RunStepDetail[]): StepsByNode {
  const byNode = new Map<string, RunStepDetail[]>();
  for (const step of steps) {
    const existing = byNode.get(step.nodeId);
    if (existing == null) byNode.set(step.nodeId, [step]);
    else existing.push(step);
  }
  return byNode;
}

/**
 * The execution an event or tool call at `ts` belongs to.
 *
 * "The node's step" is not one thing: a loop body and a rerun-from-checkpoint
 * both execute the same node again under the same run. Matching on node id
 * alone borrows the first execution's label and loop index for all of them, and
 * lets one recorded decision suppress every execution's completion line, so the
 * latest execution that had already started is the answer.
 */
function stepAt(steps: readonly RunStepDetail[] | undefined, ts: number | null) {
  if (steps == null || steps.length === 0) return undefined;
  if (ts == null) return steps[0];
  let match = steps[0];
  for (const step of steps) {
    if (step.startedAt != null && step.startedAt <= ts) match = step;
  }
  return match;
}

function byActor(actor: string | null): string {
  return actor ? ` - by ${actor}` : "";
}

/** Resolved actor for an event line: backend-resolved name first, then the
 *  decidedByLabel bridge on the bare actor id (null when unknown). */
function eventActor(event: RunEvent, detail: RunDetail | null): string | null {
  return event.actorName ?? decidedByLabel(event.actorId, detail);
}

/** Lines synthesized from the run's recorded events (Slice B). */
function eventLines(
  detail: RunDetail,
  stepsByNode: StepsByNode,
  nodeNames?: Map<string, string>,
): ConsoleLine[] {
  const lines: ConsoleLine[] = [];
  for (const event of detail.events) {
    const by = byActor(eventActor(event, detail));
    const base = {
      id: `${event.id}:event`,
      ts: event.createdAt,
      nodeId: event.nodeId ?? undefined,
    };
    switch (event.kind) {
      case "checkpoint_decision": {
        const decision = eventDecision(event.meta);
        if (decision == null) break;
        const step = stepAt(
          event.nodeId != null ? stepsByNode.get(event.nodeId) : undefined,
          event.createdAt,
        );
        const label =
          step != null
            ? stepLabel(step, nodeNames)
            : (fallbackLabel(event.nodeId, nodeNames) ?? tr("workflow.checkpoint", "Checkpoint"));
        const comment =
          typeof event.meta.comment === "string" && event.meta.comment.length > 0
            ? ` - "${event.meta.comment}"`
            : "";
        lines.push({
          ...base,
          kind: "governance",
          level: decision === "rejected" ? "warn" : "info",
          iteration: step?.loopIndex,
          text: `${decision} "${label}"${by}${comment}`,
        });
        break;
      }
      case "checkpoint_file_uploaded":
      case "checkpoint_file_saved": {
        const step = stepAt(
          event.nodeId != null ? stepsByNode.get(event.nodeId) : undefined,
          event.createdAt,
        );
        const label =
          step != null
            ? stepLabel(step, nodeNames)
            : (fallbackLabel(event.nodeId, nodeNames) ?? tr("workflow.checkpoint", "Checkpoint"));
        const filename =
          typeof event.meta.filename === "string" && event.meta.filename.length > 0
            ? event.meta.filename
            : "a file";
        lines.push({
          ...base,
          kind: "governance",
          level: "info",
          iteration: step?.loopIndex,
          text:
            event.kind === "checkpoint_file_saved"
              ? `saved ${filename} from "${label}"${by}`
              : `uploaded ${filename} to "${label}"${by}`,
        });
        break;
      }
      case "checkpoint_rerun": {
        const nodeIds = Array.isArray(event.meta.node_ids) ? event.meta.node_ids : [];
        const count = nodeIds.length;
        lines.push({
          ...base,
          kind: "governance",
          level: "info",
          text: `re-ran ${count} upstream step${count === 1 ? "" : "s"} - prior outputs discarded${by}`,
        });
        break;
      }
      case "run_cancelled":
        lines.push({ ...base, kind: "governance", level: "warn", text: `run cancelled${by}` });
        break;
      case "run_retried": {
        const mode = event.meta.mode === "full" ? "full" : "resume";
        lines.push({
          ...base,
          kind: "governance",
          level: "info",
          text: `retried (${mode})${by}`,
        });
        break;
      }
      case "step_attempt_failed": {
        // A retried attempt, not the step's verdict - it never suppresses the
        // step's own outcome line, and it carries no actor (nothing human).
        const step = stepAt(
          event.nodeId != null ? stepsByNode.get(event.nodeId) : undefined,
          event.createdAt,
        );
        const label =
          step != null
            ? stepLabel(step, nodeNames)
            : (fallbackLabel(event.nodeId, nodeNames) ?? tr("workflow.step.fallback", "Step"));
        const loopIndex =
          typeof event.meta.loop_index === "number"
            ? event.meta.loop_index
            : (step?.loopIndex ?? null);
        const attempt = typeof event.meta.attempt === "number" ? event.meta.attempt : null;
        const error =
          typeof event.meta.error === "string" && event.meta.error.length > 0
            ? ` - ${event.meta.error}`
            : "";
        const which = attempt != null ? `attempt ${attempt} failed` : "attempt failed";
        lines.push({
          ...base,
          kind: "step",
          level: "error",
          iteration: loopIndex,
          text: `${label}${iterationTag(loopIndex)} ${which}${error}`,
        });
        break;
      }
      case "run_enqueued":
        lines.push({ ...base, kind: "run", level: "info", text: "queued to worker" });
        break;
      default:
        break;
    }
  }
  return lines;
}

function actionLines(
  detail: RunDetail,
  stepsByNode: StepsByNode,
  nodeNames?: Map<string, string>,
): ConsoleLine[] {
  return detail.actions.map((action) => {
    const step = stepAt(stepsByNode.get(action.nodeId), action.createdAt);
    const label =
      step != null ? stepLabel(step, nodeNames) : (fallbackLabel(action.nodeId, nodeNames) ?? tr("workflow.step.fallback", "Step"));
    const outcome =
      action.status === "succeeded" ? "" : action.status === "no_output" ? " - no output" : ` - ${action.status}`;
    return {
      id: `${action.id}:action`,
      ts: action.createdAt,
      kind: "action" as const,
      level: action.status === "failed" ? ("error" as const) : ("info" as const),
      nodeId: action.nodeId,
      iteration: step?.loopIndex,
      text: `${label} called ${action.toolName}${outcome}`,
    };
  });
}

/** Step ids whose decision is covered by a well-formed checkpoint_decision
 *  event - envelope parsing (and the plain completion line it replaces) is
 *  skipped for exactly these, so a decision never prints twice.
 *
 *  Keyed by step, not by node: a checkpoint that executes twice (a loop body, or
 *  a rerun of the same node) gets one decision per execution, and keying by node
 *  would let the first decision silence every later execution's line. */
function eventDecidedStepIds(
  detail: RunDetail | null,
  stepsByNode: StepsByNode,
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const event of detail?.events ?? []) {
    if (event.kind !== "checkpoint_decision" || event.nodeId == null) continue;
    if (eventDecision(event.meta) == null) continue;
    const step = stepAt(stepsByNode.get(event.nodeId), event.createdAt);
    if (step != null) ids.add(step.id);
  }
  return ids;
}

export function buildConsoleLines(
  detail: RunDetail | null,
  steps: readonly RunStepDetail[],
  streamNotes: readonly StreamNote[],
  runStatus: WorkflowRunStatus | null,
  nodeNames?: Map<string, string>,
): ConsoleLine[] {
  const lines: ConsoleLine[] = [];
  const stepsByNode = groupStepsByNode(steps);
  const decidedByEvent = eventDecidedStepIds(detail, stepsByNode);

  for (const step of steps) {
    const label = stepLabel(step, nodeNames);
    const tag = iterationTag(step.loopIndex);
    const checkpoint = step.nodeType === "checkpoint";
    if (step.startedAt != null) {
      // A reached checkpoint is an approval request, not a step start - the
      // governance line replaces the plain one so request -> decision reads
      // as a spine (mirroring decision-replaces-completion below).
      lines.push(
        checkpoint
          ? {
              id: `${step.id}:requested`,
              ts: step.startedAt,
              kind: "governance",
              level: "info",
              nodeId: step.nodeId,
              iteration: step.loopIndex,
              text: `approval requested "${label}"${tag}`,
            }
          : {
              id: `${step.id}:started`,
              ts: step.startedAt,
              kind: "step",
              level: "info",
              nodeId: step.nodeId,
              iteration: step.loopIndex,
              text: `${label}${tag} started`,
            },
      );
    }
    // A recorded checkpoint_decision event replaces both the envelope decision
    // line and the plain completion line for this node (the event line is
    // synthesized in eventLines); envelope parsing remains the fallback.
    const eventDecided = checkpoint && decidedByEvent.has(step.id);
    const decision = checkpoint && !eventDecided ? parseApprovalDecision(step.outputData) : null;
    if (decision != null) {
      const comment = decision.comment != null ? ` - "${decision.comment}"` : "";
      lines.push({
        id: `${step.id}:decision`,
        ts: step.completedAt,
        kind: "governance",
        level: decision.decision === "rejected" ? "warn" : "info",
        nodeId: step.nodeId,
        iteration: step.loopIndex,
        text: `${decision.decision} "${label}"${byActor(decidedByLabel(decision.decidedBy, detail))}${comment}`,
      });
    } else if (!eventDecided && isTerminalRunStatus(step.status)) {
      const parts = [`${label}${tag} -> ${step.status}`];
      if (step.durationMs != null) parts.push(formatDurationMs(step.durationMs));
      const tokens = stepTokenTotal(step);
      if (tokens != null) parts.push(`${formatTokenCount(tokens)} tok`);
      lines.push({
        id: `${step.id}:completed`,
        ts: step.completedAt,
        kind: "step",
        level: TERMINAL_LEVEL[step.status] ?? "info",
        nodeId: step.nodeId,
        iteration: step.loopIndex,
        text: parts.join(" - "),
      });
    }
  }

  const hasRunNotes = streamNotes.some((note) => note.kind === "run");
  if (detail != null && !hasRunNotes) {
    if (detail.startedAt != null) {
      lines.push({
        id: `${detail.id}:run-started`,
        ts: detail.startedAt,
        kind: "run",
        level: "info",
        text: "run started",
      });
    }
    const status = runStatus ?? detail.status;
    if (isTerminalRunStatus(status)) {
      const parts = [`run -> ${status}`];
      if (detail.durationMs != null) parts.push(formatDurationMs(detail.durationMs));
      if (detail.runError != null && detail.runError.message.length > 0) {
        parts.push(detail.runError.message);
      }
      lines.push({
        id: `${detail.id}:run-completed`,
        ts: detail.completedAt,
        kind: "run",
        level: TERMINAL_LEVEL[status] ?? "info",
        text: parts.join(" - "),
      });
    }
  }

  if (detail != null && (detail.events.length > 0 || detail.actions.length > 0)) {
    lines.push(...eventLines(detail, stepsByNode, nodeNames));
    lines.push(...actionLines(detail, stepsByNode, nodeNames));
  }

  for (const note of streamNotes) {
    lines.push({ id: note.id, ts: note.ts, kind: note.kind, level: note.level, text: note.text });
  }

  return lines.sort(byTsNullsLast);
}

export function filterConsoleLines(
  lines: readonly ConsoleLine[],
  filter: ConsoleFilter,
): ConsoleLine[] {
  const query = filter.query.trim().toLowerCase();
  return lines.filter((line) => {
    // Locked: governance is never an error, whatever its level says.
    if (filter.tab === "errors" && (line.level !== "error" || line.kind === "governance")) {
      return false;
    }
    // Audit is the accountable record: what people decided AND what the agents
    // did to the outside world. A failed tool call still reaches Errors, since
    // only `governance` carries the never-an-error rule.
    if (filter.tab === "governance" && line.kind !== "governance" && line.kind !== "action") {
      return false;
    }
    if (filter.nodeId != null && line.nodeId !== filter.nodeId) return false;
    if (query.length > 0 && !line.text.toLowerCase().includes(query)) return false;
    return true;
  });
}

export function filterWaterfall(
  waterfall: Waterfall,
  filter: ConsoleFilter,
  actionNodeIds?: ReadonlySet<string>,
): Waterfall {
  const query = filter.query.trim().toLowerCase();
  if (filter.tab === "all" && filter.nodeId == null && query.length === 0) return waterfall;
  return {
    ...waterfall,
    rows: waterfall.rows.filter((row) => {
      if (filter.tab === "errors" && row.status !== "failed") return false;
      if (
        filter.tab === "governance" &&
        !row.compressed &&
        !(actionNodeIds?.has(row.ref.nodeId) ?? false)
      ) {
        return false;
      }
      if (filter.nodeId != null && row.ref.nodeId !== filter.nodeId) return false;
      if (query.length > 0 && !row.label.toLowerCase().includes(query)) return false;
      return true;
    }),
  };
}

/** Distinct node ids present in the lines, first-seen order - the node filter menu. */
export function consoleNodeIds(lines: readonly ConsoleLine[]): string[] {
  const seen = new Set<string>();
  for (const line of lines) {
    if (line.nodeId != null) seen.add(line.nodeId);
  }
  return [...seen];
}

export type WaterfallRow = {
  ref: ExecutionRef;
  label: string;
  status: WorkflowRunStatus;
  startMs: number;
  durationMs: number;
  axisStart: number;
  axisWidth: number;
  compressed: boolean;
};

export type AxisBreak = {
  axisStart: number;
  axisWidth: number;
  realMs: number;
};

export type Waterfall = {
  rows: WaterfallRow[];
  windowMs: number;
  axisSpan: number;
  breaks: AxisBreak[];
};

type TimedStep = RunStepDetail & { startedAt: number };
type Interval = { start: number; end: number };

const EMPTY_WATERFALL: Waterfall = { rows: [], windowMs: 0, axisSpan: 0, breaks: [] };

const BREAK_AXIS_SHARE = 0.06;
const MAX_BREAK_AXIS_SHARE = 0.3;

/** A span the system spent waiting on a person, not working. */
function isWaitStep(step: RunStepDetail): boolean {
  return (
    step.nodeType === "checkpoint" ||
    step.nodeType === "file_upload" ||
    step.nodeType === "file_download" ||
    step.status === "waiting"
  );
}

/** Sorted, disjoint union of overlapping/touching intervals. */
function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = [...intervals].filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged[merged.length - 1];
    if (last != null && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
    else merged.push({ ...interval });
  }
  return merged;
}

/** The parts of `span` that no interval in `covers` (sorted, disjoint) overlaps. */
function subtractIntervals(span: Interval, covers: readonly Interval[]): Interval[] {
  const rest: Interval[] = [];
  let cursor = span.start;
  for (const cover of covers) {
    if (cover.end <= cursor) continue;
    if (cover.start >= span.end) break;
    if (cover.start > cursor) rest.push({ start: cursor, end: cover.start });
    cursor = Math.max(cursor, cover.end);
  }
  if (cursor < span.end) rest.push({ start: cursor, end: span.end });
  return rest;
}

/**
 * Real time -> position on the drawn axis. Machine time maps 1:1; each gap
 * collapses to `breakWidth` regardless of how long it really was, and a moment
 * INSIDE a gap maps proportionally within that break so a bar starting mid-wait
 * still lands somewhere sensible.
 */
function axisMapper(windowStart: number, gaps: readonly Interval[], breakWidth: number) {
  return (t: number): number => {
    let axis = 0;
    let cursor = windowStart;
    for (const gap of gaps) {
      if (t <= gap.start) break;
      axis += gap.start - cursor;
      cursor = gap.start;
      if (t <= gap.end) {
        const span = gap.end - gap.start;
        return axis + (span > 0 ? ((t - gap.start) / span) * breakWidth : 0);
      }
      axis += breakWidth;
      cursor = gap.end;
    }
    return axis + (t - cursor);
  };
}

/**
 * One row per execution, startedAt asc, normalized to the run's own window.
 * Steps that never started (e.g. pending rows in a cancelled run) have no
 * position and are excluded; an execution without a recorded end extends to
 * the window's end. `nowMs` (live runs only) pushes that end to the present so
 * an in-flight step reads as still running instead of as a zero-width bar; it
 * can only extend the window, never shrink it.
 *
 * Human waits are collapsed OUT of the drawn axis. Machine time and human time
 * are not the same quantity: an approval that sat for eight days against fifty
 * seconds of work would take 99.99% of a linear axis and squeeze every real bar
 * to the same invisible sliver. Only the stretch of a wait that no real step
 * overlaps collapses, so a wait running alongside actual work still buys the
 * width that work needs. Rows keep their true `startMs`/`durationMs`; only the
 * `axis*` fields are compressed.
 */
export function buildWaterfall(
  steps: readonly RunStepDetail[],
  detail: RunDetail | null,
  nowMs?: number,
  nodeNames?: Map<string, string>,
): Waterfall {
  const runId = detail?.id ?? "";
  const timed = steps.filter((step): step is TimedStep => step.startedAt != null);
  timed.sort((a, b) => a.startedAt - b.startedAt);
  if (timed.length === 0) return EMPTY_WATERFALL;

  const windowStart = timed[0].startedAt;
  const ends = timed.map((step) =>
    step.completedAt ?? (step.durationMs != null ? step.startedAt + step.durationMs : null),
  );
  let windowEnd = nowMs != null ? Math.max(windowStart, nowMs) : windowStart;
  for (let i = 0; i < timed.length; i++) {
    windowEnd = Math.max(windowEnd, ends[i] ?? timed[i].startedAt);
  }
  const windowMs = windowEnd - windowStart;

  const spans = timed.map((step, i): Interval => ({
    start: step.startedAt,
    end: Math.max(ends[i] ?? windowEnd, step.startedAt),
  }));
  const machine = mergeIntervals(spans.filter((_, i) => !isWaitStep(timed[i])));
  const gaps = mergeIntervals(
    spans.filter((_, i) => isWaitStep(timed[i])).flatMap((span) => subtractIntervals(span, machine)),
  );

  // Each break takes a fixed share of the FINISHED axis, so the machine span is
  // what is left over: axisSpan = machineSpan / (1 - total break share).
  const machineSpan = windowMs - gaps.reduce((sum, gap) => sum + (gap.end - gap.start), 0);
  const share = gaps.length > 0 ? Math.min(BREAK_AXIS_SHARE, MAX_BREAK_AXIS_SHARE / gaps.length) : 0;
  // A run that only ever waited has no machine time to scale against; spacing
  // the breaks evenly is the honest picture of "nothing happened but waiting".
  const breakWidth =
    gaps.length === 0 ? 0 : machineSpan > 0 ? (machineSpan / (1 - share * gaps.length)) * share : 1;
  const toAxis = axisMapper(windowStart, gaps, breakWidth);

  const rows = timed.map((step, i): WaterfallRow => {
    const end = spans[i].end;
    const axisStart = toAxis(step.startedAt);
    return {
      ref: executionRef(runId, step),
      label: `${stepLabel(step, nodeNames)}${iterationTag(step.loopIndex)}`,
      status: step.status,
      startMs: step.startedAt - windowStart,
      durationMs: end - step.startedAt,
      axisStart,
      axisWidth: toAxis(end) - axisStart,
      compressed: isWaitStep(step),
    };
  });

  return {
    rows,
    windowMs,
    axisSpan: toAxis(windowEnd),
    breaks: gaps.map((gap) => ({
      axisStart: toAxis(gap.start),
      axisWidth: breakWidth,
      realMs: gap.end - gap.start,
    })),
  };
}

/** HH:MM:SS in the viewer's zone; "-" when the line has no timestamp. */
export function formatConsoleTime(ts: number | null, timeZone: string): string {
  if (ts == null) return "-";
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone }).format(ts);
}
