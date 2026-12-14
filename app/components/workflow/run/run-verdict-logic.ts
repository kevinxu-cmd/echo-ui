import { formatDurationMs } from "~/lib/workflow-view";
import type {
  RunEvent,
  RunStepDetail,
  WorkflowRunError,
  WorkflowRunStatus,
} from "~/lib/workflows.mappers";
import { tr } from "~/lib/tr";

export type RunVerdictKind =
  | "clean"
  | "blocked"
  | "failed"
  | "rejected"
  | "cancelled"
  | "running"
  | "pending";

export type RunVerdict = {
  kind: RunVerdictKind;
  failedNodeId: string | null;
};

export function deriveRunVerdict(
  status: WorkflowRunStatus | null,
  runError: WorkflowRunError | null,
  steps: readonly RunStepDetail[],
): RunVerdict {
  const failedStep = [...steps].reverse().find((step) => step.status === "failed") ?? null;
  const failedNodeId = runError?.sourceNodeId ?? failedStep?.nodeId ?? null;
  switch (status) {
    case "succeeded":
      return { kind: "clean", failedNodeId: null };
    case "waiting":
      return { kind: "blocked", failedNodeId: null };
    case "failed":
      return { kind: "failed", failedNodeId };
    case "rejected":
      return { kind: "rejected", failedNodeId: null };
    case "cancelled":
      return { kind: "cancelled", failedNodeId: null };
    case "running":
      return { kind: "running", failedNodeId: null };
    default:
      return { kind: "pending", failedNodeId: null };
  }
}

export const RUN_QUEUE_STALL_MS = 120_000;
// 3 attempts × 120s timeout + retry backoff; step row only written on settle.
const HEALTHY_RETRY_CEILING_MS = 3 * 120_000 + (2 + 4) * 1_000;
export const RUN_ACTIVITY_STALL_MS = HEALTHY_RETRY_CEILING_MS + 60_000;

export type RunStall = {
  kind: "queue" | "activity";
  detail: string;
};

export function deriveRunStall(
  status: WorkflowRunStatus | null,
  timing: {
    createdAt: number;
    startedAt: number | null;
    events?: readonly RunEvent[];
  } | null,
  steps: readonly RunStepDetail[],
  nowMs: number,
): RunStall | null {
  if (timing == null) return null;
  if (status === "pending") {
    const queuedMs = nowMs - timing.createdAt;
    if (queuedMs <= RUN_QUEUE_STALL_MS) return null;
    return {
      kind: "queue",
      detail: tr(
        "workflow.verdict.queueStall",
        "Queued for {{duration}} - the worker may not be picking up runs",
        { duration: formatDurationMs(queuedMs) },
      ),
    };
  }
  if (status === "running") {
    // Latest sign of life: any step timestamp, any recorded attempt failure
    // (the only thing a retrying node emits before it settles), else the run's
    // own start.
    let lastActivity: number | null = timing.startedAt;
    const mark = (ts: number | null) => {
      if (ts != null && (lastActivity == null || ts > lastActivity)) lastActivity = ts;
    };
    for (const step of steps) {
      mark(step.startedAt);
      mark(step.completedAt);
    }
    for (const event of timing.events ?? []) {
      if (event.kind === "step_attempt_failed") mark(event.createdAt);
    }
    if (lastActivity == null) return null;
    const idleMs = nowMs - lastActivity;
    if (idleMs <= RUN_ACTIVITY_STALL_MS) return null;
    return {
      kind: "activity",
      detail: tr("workflow.verdict.activityStall", "no step activity for {{duration}}", {
        duration: formatDurationMs(idleMs),
      }),
    };
  }
  return null;
}

function executionSpanMs(step: RunStepDetail): number | null {
  if (step.durationMs != null && step.durationMs >= 0) return step.durationMs;
  if (step.startedAt != null && step.completedAt != null && step.completedAt >= step.startedAt) {
    return step.completedAt - step.startedAt;
  }
  return null;
}

// Excludes checkpoint rows — their span is human wait, not machine work.
export function machineTimeMs(steps: readonly RunStepDetail[]): number | null {
  let total: number | null = null;
  for (const step of steps) {
    if (step.nodeType === "checkpoint" || step.status === "waiting") continue;
    const span = executionSpanMs(step);
    if (span == null) continue;
    total = (total ?? 0) + span;
  }
  return total;
}
