
import { RUN_QUEUE_STALL_MS } from "~/components/workflow/run/run-verdict-logic";
import { formatRunTimestamp } from "~/components/workflow/workflow-overview-logic";
import {
  formatCost,
  formatDurationMs,
  formatTokenCount,
  isTerminalRunStatus,
  runNumberLabel,
} from "~/lib/workflow-view";
import type { RunStepAction, RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { tr } from "~/lib/tr";

export type OverviewRow = {
  key: string;
  label: string;
  value: string;
  sub: string | null;
  tone?: "warn";
};

export function statusSubline(
  streaming: boolean,
  status: WorkflowRunStatus | null,
  runNumber?: number | null,
): string {
  const base = runNumberLabel(runNumber);
  if (streaming) return tr("workflow.run.subLive", "{{run}} · live", { run: base });
  if (status != null && isTerminalRunStatus(status)) return tr("workflow.run.subComplete", "{{run}} · complete", { run: base });
  return base;
}

export function principalLine(triggerType: string, createdByName: string | null): string {
  const name = createdByName ?? tr("common.unknown", "Unknown");
  return triggerType === "webhook" || triggerType === "cron" ? tr("workflow.run.onBehalfOf", "on behalf of {{name}}", { name }) : name;
}

export type RunTimingInput = {
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
};

export function formatAbsoluteTimestamp(ms: number, timeZone: string): string {
  return new Date(ms).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}

export function deriveTimingRows(
  timing: RunTimingInput,
  status: WorkflowRunStatus | null,
  nowMs: number,
  timeZone: string,
): OverviewRow[] {
  const rows: OverviewRow[] = [
    {
      key: "created",
      label: "Created",
      value: formatAbsoluteTimestamp(timing.createdAt, timeZone),
      sub: formatRunTimestamp(nowMs, timing.createdAt, timeZone),
    },
  ];
  if (timing.startedAt == null) {
    if (status === "pending") {
      const queuedMs = Math.max(0, nowMs - timing.createdAt);
      const stalled = queuedMs > RUN_QUEUE_STALL_MS;
      rows.push({
        key: "queued",
        label: "Queued",
        value: formatDurationMs(queuedMs),
        sub: stalled
          ? tr("workflow.run.workerStalled", "worker may be stalled")
          : tr("workflow.run.elapsed", "elapsed"),
        ...(stalled ? { tone: "warn" as const } : {}),
      });
    }
    return rows;
  }
  rows.push({
    key: "queued",
    label: "Queued",
    value: formatDurationMs(Math.max(0, timing.startedAt - timing.createdAt)),
    sub: null,
  });
  if (timing.completedAt != null) {
    rows.push({
      key: "duration",
      label: "Duration",
      value: formatDurationMs(Math.max(0, timing.completedAt - timing.startedAt)),
      sub: null,
    });
  } else if (status != null && !isTerminalRunStatus(status)) {
    rows.push({
      key: "duration",
      label: "Duration",
      value: formatDurationMs(Math.max(0, nowMs - timing.startedAt)),
      sub: tr("workflow.run.elapsed", "elapsed"),
    });
  }
  return rows;
}

export type RunNodeCounts = { executed: number; succeeded: number; failed: number };

export function deriveNodeCounts(
  steps: readonly Pick<RunStepDetail, "nodeId" | "status">[],
): RunNodeCounts {
  const all = new Set<string>();
  const failed = new Set<string>();
  const notSucceeded = new Set<string>();
  for (const s of steps) {
    all.add(s.nodeId);
    if (s.status === "failed") failed.add(s.nodeId);
    if (s.status !== "succeeded") notSucceeded.add(s.nodeId);
  }
  let succeeded = 0;
  for (const nodeId of all) {
    if (!notSucceeded.has(nodeId)) succeeded += 1;
  }
  return { executed: all.size, succeeded, failed: failed.size };
}

export function formatNodeCounts(counts: RunNodeCounts): string {
  const parts = [tr("workflow.run.countExecuted", "{{n}} executed", { n: counts.executed })];
  if (counts.succeeded > 0) parts.push(tr("workflow.run.countSucceeded", "{{n}} succeeded", { n: counts.succeeded }));
  if (counts.failed > 0) parts.push(tr("workflow.run.countFailed", "{{n}} failed", { n: counts.failed }));
  return parts.join(" · ");
}

export function deriveTotalsRows(
  totals: { totalTokens: number | null; totalCost: number | null },
  steps: readonly Pick<RunStepDetail, "nodeId" | "status">[],
): OverviewRow[] {
  const rows: OverviewRow[] = [];
  if (totals.totalTokens != null) {
    rows.push({ key: "tokens", label: "Tokens", value: formatTokenCount(totals.totalTokens), sub: null });
  }
  if (totals.totalCost != null) {
    rows.push({ key: "cost", label: "Cost", value: formatCost(totals.totalCost), sub: null });
  }
  rows.push({ key: "nodes", label: "Nodes", value: formatNodeCounts(deriveNodeCounts(steps)), sub: null });
  return rows;
}

export function formatRunInput(input: Record<string, unknown> | null): string | null {
  if (input == null) return null;
  try {
    return JSON.stringify(input, null, 2);
  } catch {
    return String(input);
  }
}

export function executionRowLabel(loopIndex: number | null): string {
  return loopIndex == null
    ? tr("workflow.run.execRun", "run")
    : tr("workflow.run.iteration", "iteration {{n}}", { n: loopIndex });
}

export function attemptChipLabel(attempt: number): string | null {
  return attempt > 1 ? tr("workflow.run.attempt", "attempt {{n}}/3", { n: attempt }) : null;
}

export function isExecutionExpanded(
  stepId: string,
  latestStepId: string | null,
  overrides: ReadonlyMap<string, boolean>,
): boolean {
  return overrides.get(stepId) ?? stepId === latestStepId;
}

/** A node's tool calls, split into the executions that still exist and the ones
 *  whose execution a checkpoint rerun discarded. */
export type NodeActionGroups = {
  /** Step id -> that execution's calls, `sequence` ascending. */
  byStepId: ReadonlyMap<string, RunStepAction[]>;
  /**
   * `step_id === null` rows, `sequence` ascending. Their execution was deleted
   * by a checkpoint rerun, but the side effect really happened (design doc 8c),
   * so they are surfaced under the node rather than dropped.
   */
  orphaned: RunStepAction[];
};

/** Group one node's slice of the run's flat `actions` list for display. */
export function groupNodeActions(
  actions: readonly RunStepAction[],
  nodeId: string,
): NodeActionGroups {
  const byStepId = new Map<string, RunStepAction[]>();
  const orphaned: RunStepAction[] = [];
  for (const action of actions) {
    if (action.nodeId !== nodeId) continue;
    if (action.stepId == null) {
      orphaned.push(action);
      continue;
    }
    const bucket = byStepId.get(action.stepId);
    if (bucket == null) byStepId.set(action.stepId, [action]);
    else bucket.push(action);
  }
  const bySequence = (a: RunStepAction, b: RunStepAction) => a.sequence - b.sequence;
  for (const bucket of byStepId.values()) bucket.sort(bySequence);
  orphaned.sort(bySequence);
  return { byStepId, orphaned };
}
