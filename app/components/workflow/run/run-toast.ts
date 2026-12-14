/**
 * Maps a workflow run's live state onto the toast that reports it.
 *
 * Pure: no React, no I/O. The driver (`run-toast-driver.tsx`) owns the SSE
 * subscription and the mutations; this decides only what the toast says, which
 * tone it carries, whether it may auto-dismiss, and which actions it offers.
 */


import type { RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import type { ToastTone } from "~/lib/toast-store";
import { formatDurationMs, formatTokenCount, stepDisplayName } from "~/lib/workflow-view";
import { parseReviewPayload } from "~/lib/review-payload";
import { tr } from "~/lib/tr";

/**
 * Which mutating action a toast button asks the driver to perform. `stop`
 * cancels the run whatever its button says, `upload` asks for a file to
 * resolve a waiting file-upload step, and `review` opens the run on its review.
 */
export type RunToastActionKind = "stop" | "approve" | "reject" | "upload" | "resume" | "viewTrace" | "review";

/** Router state the toast's Review navigates with, so a run page that is already open reopens a closed review. */
export const OPEN_REVIEW_STATE = { openReview: true } as const;

export type RunToastAction = {
  kind: RunToastActionKind;
  label: string;
  /** Quiet actions render as text rather than a solid button. */
  quiet: boolean;
};

export type RunToastDescriptor = {
  tone: ToastTone;
  title: string;
  description: string | null;
  /** Milliseconds until auto-dismiss; `null` stays until acted on. */
  duration: number | null;
  actions: RunToastAction[];
  /**
   * The waiting step a decision applies to. Null unless the run is `waiting`,
   * which is also why the driver cannot submit a decision from status alone.
   */
  waitingStepId: string | null;
};

/** A settled run's toast clears itself; anything needing a decision does not. */
const SETTLED_DURATION = 5000;

function viewTrace(quiet = true): RunToastAction {
  return { kind: "viewTrace", label: tr("workflow.toast.viewTrace", "View trace"), quiet };
}

function label(step: RunStepDetail, nodeLabels: Record<string, string>): string {
  return stepDisplayName(step, nodeLabels[step.nodeId]);
}

/**
 * The step a "Step n of m" counter should name: the running one if there is
 * one, else the most recent to have started.
 */
function currentStep(steps: readonly RunStepDetail[]): RunStepDetail | null {
  const running = steps.find((step) => step.status === "running");
  if (running) return running;
  return steps.length > 0 ? steps[steps.length - 1] : null;
}

/**
 * `waiting` rows survive a checkpoint rerun server-side without SSE signalling
 * the deletion, so the last one wins rather than the first.
 */
function waitingStep(steps: readonly RunStepDetail[]): RunStepDetail | null {
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    if (steps[i].status === "waiting") return steps[i];
  }
  return null;
}

function progressLine(
  steps: readonly RunStepDetail[],
  nodeLabels: Record<string, string>,
  expectedSteps: number | null,
): string | null {
  const step = currentStep(steps);
  if (!step) return tr("runs.starting", "Starting…");
  // The engine only reports steps it has reached, so the count from a saved
  // node total is the honest denominator when we have one.
  const total = expectedSteps != null && expectedSteps > steps.length ? expectedSteps : steps.length;
  return tr("workflow.toast.stepOf", "Step {{n}} of {{total}} · {{name}}", {
    n: steps.length,
    total,
    name: label(step, nodeLabels),
  });
}

function settledLine(steps: readonly RunStepDetail[], durationMs: number | null): string | null {
  const parts: string[] = [];
  if (steps.length > 0) {
    parts.push(
      tr("workflow.toast.steps", {
        count: steps.length,
        defaultValue_one: "{{count}} step",
        defaultValue: "{{count}} steps",
      }),
    );
  }
  if (durationMs != null) parts.push(formatDurationMs(durationMs));
  const tokens = steps.reduce((sum, step) => {
    if (!step.tokenUsage) return sum;
    return sum + step.tokenUsage.promptTokens + step.tokenUsage.completionTokens;
  }, 0);
  // Same shape the Last run card uses, so the two never disagree.
  if (tokens > 0) parts.push(tr("workflow.toast.tokens", "{{tokens}} tokens", { tokens: formatTokenCount(tokens) }));
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function runToastDescriptor({
  status,
  steps,
  workflowName,
  nodeLabels = {},
  error = null,
  errorNodeId = null,
  durationMs = null,
  expectedSteps = null,
  canMutate,
  saveChoiceLabel,
}: {
  status: WorkflowRunStatus | null;
  steps: readonly RunStepDetail[];
  workflowName: string;
  nodeLabels?: Record<string, string>;
  error?: string | null;
  errorNodeId?: string | null;
  durationMs?: number | null;
  /** Node count from the workflow definition, for an honest "of m". */
  expectedSteps?: number | null;
  canMutate: boolean;
  saveChoiceLabel: string;
}): RunToastDescriptor {
  // `canMutate` gates every action that hits a run mutation endpoint, because
  // the backend restricts those to the run's creator.
  const mutating = (action: RunToastAction): RunToastAction[] => (canMutate ? [action] : []);

  if (status === "waiting") {
    const step = waitingStep(steps);
    const upload = step?.nodeType === "file_upload";
    const download = step?.nodeType === "file_download";
    const inputs = step?.nodeType === "agent";
    // An email is never approved unseen: Review opens the run page, which opens its review.
    const decide: RunToastAction[] = download || inputs
      ? [
          { kind: "stop", label: tr("common.cancel", "Cancel"), quiet: true },
          {
            kind: "viewTrace",
            label: inputs ? tr("workflow.toast.fillIn", "Fill in") : saveChoiceLabel,
            quiet: false,
          },
        ]
      : upload
      ? [
          { kind: "stop", label: tr("common.cancel", "Cancel"), quiet: true },
          { kind: "upload", label: tr("workflow.toast.upload", "Upload"), quiet: false },
        ]
      : parseReviewPayload(step?.inputData)?.format === "email"
      ? [{ kind: "review", label: tr("workflow.toast.review", "Review"), quiet: false }]
      : [
          { kind: "reject", label: tr("runs.reject", "Reject"), quiet: true },
          { kind: "approve", label: tr("runs.approve", "Approve"), quiet: false },
        ];
    return {
      tone: "warning",
      title: download
        ? saveChoiceLabel
        : inputs
          ? tr("workflow.toast.waitingInputs", "Waiting for your input")
          : upload
          ? tr("workflow.toast.waitingUpload", "Waiting for upload")
          : tr("workflow.toast.waitingApproval", "Waiting for approval"),
      description: step ? label(step, nodeLabels) : null,
      duration: null,
      actions: canMutate ? decide : [viewTrace()],
      waitingStepId: step?.id ?? null,
    };
  }

  if (status === "failed") {
    const failedStep = [...steps].reverse().find((s) => s.nodeId === errorNodeId);
    const failedName = failedStep
      ? label(failedStep, nodeLabels)
      : errorNodeId
        ? nodeLabels[errorNodeId]
        : undefined;
    return {
      tone: "error",
      title: failedName
        ? tr("workflow.toast.failedAt", "Run failed at {{name}}", { name: failedName })
        : tr("workflow.toast.failed", "{{name}} failed", { name: workflowName }),
      description: error?.trim() || null,
      duration: null,
      actions: [viewTrace(), ...mutating({ kind: "resume", label: tr("workflow.toast.resume", "Resume"), quiet: false })],
      waitingStepId: null,
    };
  }

  if (status === "succeeded") {
    return {
      tone: "success",
      title: tr("workflow.toast.finished", "{{name}} finished", { name: workflowName }),
      description: settledLine(steps, durationMs),
      duration: SETTLED_DURATION,
      actions: [viewTrace()],
      waitingStepId: null,
    };
  }

  if (status === "cancelled") {
    return {
      tone: "default",
      title: tr("workflow.toast.stopped", "{{name}} stopped", { name: workflowName }),
      description: null,
      duration: SETTLED_DURATION,
      actions: [viewTrace()],
      waitingStepId: null,
    };
  }

  // pending, running, or not yet reported. View trace takes the solid right-hand
  // slot that Approve held a moment earlier, so a second click after approving
  // opens the trace instead of cancelling the run, which cannot be resumed.
  return {
    tone: "loading",
    title: tr("workflow.toast.running", "Running {{name}}", { name: workflowName }),
    description: progressLine(steps, nodeLabels, expectedSteps),
    duration: null,
    actions: [...mutating({ kind: "stop", label: tr("workflow.run.stop", "Stop"), quiet: true }), viewTrace(false)],
    waitingStepId: null,
  };
}

/** Stable per-run toast id, so every event updates one toast in place. */
export function runToastId(runId: string): string {
  return `run:${runId}`;
}
