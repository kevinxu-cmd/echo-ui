/**
 * Turns every tracked workflow run into a toast.
 *
 * Mounted once in `root.tsx`, so a run started on the workflow editor keeps
 * reporting while the user is anywhere else in the app. This replaces the
 * execution trace that used to be docked inside the Canvas editor drawer: that
 * showed a run only while you were looking at one screen, and it was the reason
 * the drawer could never unmount.
 *
 * One `<RunToast>` is mounted per tracked run. Each owns an SSE subscription
 * through `useRunEventStream`, which is refcounted per run id, so a Run-mode
 * tab watching the same run still shares a single connection.
 */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router";

import { toast, type ToastOptions } from "~/components/ui/organisms/toaster";
import { priorityRunResolved } from "~/lib/priority-store";
import { OPEN_REVIEW_STATE, runToastDescriptor, runToastId, type RunToastActionKind } from "./run-toast";
import { useRunEventStream } from "~/lib/workflow-run-stream";
import {
  getTrackedRunsServerSnapshot,
  getTrackedRunsSnapshot,
  runTraceHref,
  subscribeTrackedRuns,
  supersedeRun,
  untrackRun,
  type TrackedRun,
} from "~/lib/workflow-run-registry";
import type { RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import type { ToastTone } from "~/lib/toast-store";
import { buildWorkflowFileRunInput, pickWorkflowRunFile } from "~/lib/workflow-file-run-input";
import { tr } from "~/lib/tr";

/** How long a succeeded run stays tracked after its toast has had time to read. */
const UNTRACK_DELAY_MS = 15_000;

const EMIT: Record<ToastTone, (title: string, options?: ToastOptions) => string> = {
  default: toast,
  success: toast.success,
  error: toast.error,
  warning: toast.warning,
  loading: toast.loading,
};

type RunActionResult = { error: string | null; runId: string | null };

export async function postRunAction(body: Record<string, string>): Promise<RunActionResult> {
  const formData = new FormData();
  for (const [key, value] of Object.entries(body)) formData.set(key, value);
  try {
    const response = await fetch("/api/workflow-run", { method: "POST", body: formData });
    const data = (await response.json()) as { ok?: boolean; error?: string; runId?: string };
    if (!data.ok) return { error: data.error ?? tr("workflow.couldNotUpdateRun", "Could not update the run."), runId: null };
    return { error: null, runId: data.runId ?? null };
  } catch {
    return { error: tr("workflow.couldNotReachServer", "Could not reach the server."), runId: null };
  }
}

export function RunToastDriver() {
  const runs = useSyncExternalStore(
    subscribeTrackedRuns,
    getTrackedRunsSnapshot,
    getTrackedRunsServerSnapshot,
  );
  return (
    <>
      {runs.map((run) => (
        <RunToast key={run.runId} run={run} />
      ))}
    </>
  );
}

function RunToast({ run }: { run: TrackedRun }) {
  const [status, setStatus] = useState<WorkflowRunStatus | null>(null);
  const [steps, setSteps] = useState<RunStepDetail[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorNodeId, setErrorNodeId] = useState<string | null>(null);
  const navigate = useNavigate();

  const { runId, workflowName, canMutate, nodeLabels } = run;
  const traceHref = runTraceHref(run);
  const toastId = runToastId(runId);

  useRunEventStream(runId, {
    onSteps: (id, next) => {
      if (id === runId) setSteps(next);
    },
    onRunStatus: (id, next, meta) => {
      if (id !== runId) return;
      setStatus(next);
      setError(meta.error ?? null);
      if (meta.errorNodeId !== undefined) setErrorNodeId(meta.errorNodeId);
    },
    onDone: (id, next) => {
      if (id === runId) setStatus(next);
    },
  });

  // A succeeded run is dropped after a grace period. Failed and cancelled runs
  // keep their actions, so they are untracked when the user dismisses instead.
  useEffect(() => {
    if (status !== "succeeded") return;
    const timer = window.setTimeout(() => untrackRun(runId), UNTRACK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [status, runId]);

  const descriptor = runToastDescriptor({
    status,
    steps,
    workflowName,
    nodeLabels,
    error,
    errorNodeId,
    canMutate,
    saveChoiceLabel: tr("workflow.waitingForSaveChoice", "Choose where to save"),
  });

  // Read inside the click handler rather than captured, so a decision always
  // targets the step that is waiting right now.
  const waitingStepIdRef = useRef(descriptor.waitingStepId);
  waitingStepIdRef.current = descriptor.waitingStepId;
  // The toast re-pushes its buttons only after paint, so for a frame an old
  // Approve can sit over a step that now offers only Review (an email).
  const actionKindsRef = useRef(descriptor.actions.map((action) => action.kind));
  actionKindsRef.current = descriptor.actions.map((action) => action.kind);

  // One request at a time. Approving twice would 409 on the second.
  const busyRef = useRef(false);

  /** The form body for a mutating action; null when the user backs out of it. */
  const actionBody = useCallback(
    async (kind: Exclude<RunToastActionKind, "viewTrace" | "review">): Promise<Record<string, string> | null> => {
      if (kind === "stop") return { intent: "cancelRun", runId };
      if (kind === "resume") return { intent: "retryRun", runId, mode: "resume" };
      if (kind === "upload") {
        const picked = await pickWorkflowRunFile();
        if (picked == null) return null;
        const file = await buildWorkflowFileRunInput(picked);
        // A file is how an upload step is approved; the backend rejects an
        // approval for one that arrives without a file.
        return {
          intent: "stepDecision",
          runId,
          stepId: waitingStepIdRef.current ?? "",
          decision: "approved",
          file: JSON.stringify(file),
        };
      }
      return {
        intent: "stepDecision",
        runId,
        stepId: waitingStepIdRef.current ?? "",
        decision: kind === "approve" ? "approved" : "rejected",
      };
    },
    [runId],
  );

  const runAction = useCallback(
    async (kind: RunToastActionKind) => {
      if (!actionKindsRef.current.includes(kind)) return;
      if (kind === "viewTrace") {
        navigate(traceHref);
        return;
      }
      if (kind === "review") {
        navigate(traceHref, { state: OPEN_REVIEW_STATE });
        return;
      }
      if (busyRef.current) return;
      busyRef.current = true;
      let result: RunActionResult;
      try {
        const body = await actionBody(kind);
        if (body == null) return;
        result = await postRunAction(body);
      } catch (err) {
        // Only reading a picked file throws; a failed request resolves with an error.
        toast.error(
          err instanceof Error ? err.message : tr("workflow.couldNotReadFile", "Could not read that file."),
        );
        return;
      } finally {
        busyRef.current = false;
      }
      if (result.error) {
        toast.error(result.error);
        return;
      }
      // The decision, stop, or resume succeeded, so this run no longer needs a
      // human. Drop it from the queue now rather than waiting out the poll.
      priorityRunResolved(runId);
      // Resume does not continue this run, it starts a fresh one. Follow it, or
      // the toast would sit on a run that is no longer the live one.
      if (kind === "resume" && result.runId && result.runId !== runId) {
        supersedeRun(runId, result.runId);
      }
    },
    [actionBody, navigate, runId, traceHref],
  );

  const { tone, title, description, duration, actions } = descriptor;
  // Actions are a fresh array each render; this keys the effect on their shape.
  const actionKey = actions.map((action) => `${action.kind}:${action.label}`).join("|");

  useEffect(() => {
    EMIT[tone](title, {
      id: toastId,
      description,
      duration,
      // Always dismissible, including mid-run. Dismissing means "stop telling me
      // about this", not "cancel it" - the run carries on server-side and is
      // still reachable in Run mode. A toast that cannot be got rid of for the
      // length of a ten-minute run is worse than one you might close early.
      dismissible: true,
      onDismiss: () => untrackRun(runId),
      actions: actions.map((action) => ({
        label: action.label,
        variant: action.quiet ? ("quiet" as const) : ("primary" as const),
        // Acting must not close a toast that is still reporting: stopping a run
        // should leave the toast in place to show that it stopped.
        keepOpen: action.kind !== "viewTrace" && action.kind !== "review",
        onClick: () => void runAction(action.kind),
      })),
    });
    // `actions` is covered by `actionKey`; including the array itself would
    // re-push the toast on every render and restart its dismiss timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toastId, runId, tone, title, description, duration, actionKey, runAction]);

  // Leaving the registry takes the toast with it. The check matters because
  // dismissing fires `onDismiss`, which untracks: StrictMode replays this
  // cleanup on mount in development, and dismissing unconditionally there
  // untracked every run the moment its toast appeared.
  useEffect(
    () => () => {
      if (getTrackedRunsSnapshot().some((tracked) => tracked.runId === runId)) return;
      toast.dismiss(toastId);
    },
    [runId, toastId],
  );

  return null;
}
