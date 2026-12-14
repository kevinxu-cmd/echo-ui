/**
 * Deciding an attention row, shared by Home's review panel and the Needs you
 * row's quick actions so both post the same form and react the same way.
 *
 * Approving from the row is blind - the reviewer has not seen the input - so
 * it waits {@link UNDO_MS} behind an Undo toast before it is sent. Nothing has
 * been sent while that toast shows, so it is neutral and says "Approving". The pending
 * decisions live in this module, not in a component, so navigating away from
 * Home neither drops nor double-sends them, and a page that unloads first
 * sends them with a beacon.
 */
import { attentionRowState, type AttentionRow } from "~/components/home/home-core";
import { toast } from "~/components/ui/organisms/toaster";
import { downloadRunFile } from "~/components/workflow/run/run-file-preview-panel";
import { postRunAction } from "~/components/workflow/run/run-toast-driver";
import { priorityRunResolved } from "~/lib/priority-store";
import { tr } from "~/lib/tr";
import { buildWorkflowFileRunInput, pickWorkflowRunFile } from "~/lib/workflow-file-run-input";
import { trackRun } from "~/lib/workflow-run-registry";

export type DecisionKind = "approve" | "deny" | "upload" | "download" | "retry";

export type DecisionOptions = {
  /** The paused step; defaults to the row's waiting step. */
  stepId?: string;
  comment?: string;
  editedInput?: string;
  /** The file a download saves to this computer. */
  file?: { fileId: string; filename: string };
  /** Node id to label, so the run toast can name the step it is on. */
  nodeLabels?: Record<string, string>;
};

export type DecisionOutcome = "sent" | "cancelled" | "failed";

function traceHrefTemplate(row: AttentionRow): string {
  return row.runId ? row.href.replace(encodeURIComponent(row.runId), "{runId}") : row.href;
}

/**
 * The `/api/workflow-run` form for a decision. Null when there is nothing to
 * send (the file picker was dismissed); an error toast has already been shown
 * when the file could not be read or downloaded.
 */
async function decisionBody(
  row: AttentionRow,
  kind: DecisionKind,
  options: DecisionOptions,
): Promise<Record<string, string> | null | "failed"> {
  const runId = row.runId ?? "";
  if (kind === "retry") return { intent: "retryRun", runId, mode: "resume" };
  const step = { intent: "stepDecision", runId, stepId: options.stepId ?? row.waitingStep?.id ?? "" };
  if (kind === "upload") {
    const picked = await pickWorkflowRunFile();
    if (picked == null) return null;
    try {
      const file = await buildWorkflowFileRunInput(picked);
      return { ...step, decision: "approved", file: JSON.stringify(file) };
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tr("home.review.fileUnreadable", "Could not read that file."));
      return "failed";
    }
  }
  if (kind === "download") {
    // Saved first, then the step is told where it went: the run page's "Download" does the same.
    if (options.file == null || !(await downloadRunFile(options.file.fileId, options.file.filename))) {
      toast.error(tr("workflow.run.downloadFailed", "Download failed. Try again."));
      return "failed";
    }
    return { ...step, decision: "approved", saveTo: JSON.stringify({ kind: "local" }) };
  }
  const comment = options.comment?.trim();
  return {
    ...step,
    decision: kind === "approve" ? "approved" : "rejected",
    ...(comment ? { comment } : {}),
    ...(kind === "approve" && options.editedInput != null ? { editedInput: options.editedInput } : {}),
  };
}

/** The server took the decision: drop the run from the queue, then follow the run it resumed. */
export function decisionLanded(
  row: AttentionRow,
  kind: DecisionKind | "rerun",
  resultRunId: string | null,
  nodeLabels: Record<string, string> = {},
): void {
  if (row.runId) priorityRunResolved(row.runId);
  if (kind === "deny") {
    toast.success(tr("home.review.rejected", "Rejected"), { description: row.title });
    return;
  }
  trackRun({
    runId: resultRunId ?? row.runId ?? "",
    workflowName: row.title,
    traceHrefTemplate: traceHrefTemplate(row),
    nodeLabels,
    canMutate: true,
  });
}

/** Sends a decision now. Failures toast here; the caller only moves on when it was sent. */
export async function sendDecision(
  row: AttentionRow,
  kind: DecisionKind,
  options: DecisionOptions = {},
): Promise<DecisionOutcome> {
  if (row.runId == null) return "failed";
  const body = await decisionBody(row, kind, options);
  if (body == null) return "cancelled";
  if (body === "failed") return "failed";
  const result = await postRunAction(body);
  if (result.error != null) {
    toast.error(result.error);
    return "failed";
  }
  decisionLanded(row, kind, result.runId, options.nodeLabels);
  return "sent";
}

// ─────────────────────────────────────────────────────────────────────────────
// Approve with Undo
// ─────────────────────────────────────────────────────────────────────────────

export const UNDO_MS = 10_000;

const RUN_ACTION_URL = "/api/workflow-run";

type Pending = {
  row: AttentionRow;
  body: Record<string, string>;
  nodeLabels: Record<string, string>;
  timer: ReturnType<typeof setTimeout>;
  toastId: string;
  onUndo?: () => void;
};

const pending = new Map<string, Pending>();
const listeners = new Set<() => void>();
const EMPTY: ReadonlySet<string> = new Set();
/** Row states Home hides: approvals waiting out their Undo, and approvals sent. */
let hidden: ReadonlySet<string> = EMPTY;
let pagehideBound = false;

function setHidden(key: string, on: boolean): void {
  if (hidden.has(key) === on) return;
  const next = new Set(hidden);
  if (on) next.add(key);
  else next.delete(key);
  hidden = next;
  for (const listener of [...listeners]) listener();
}

export function subscribeQuickDecisions(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHiddenRowStates(): ReadonlySet<string> {
  return hidden;
}

export function getHiddenRowStatesServer(): ReadonlySet<string> {
  return EMPTY;
}

function formOf(body: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(body)) form.set(key, value);
  return form;
}

/** The page is going away: send what is pending rather than drop it. Nothing can be shown, so it is fire-and-forget. */
function flushPending(): void {
  for (const [key, entry] of [...pending]) {
    clearTimeout(entry.timer);
    pending.delete(key);
    const form = formOf(entry.body);
    if (!navigator.sendBeacon?.(RUN_ACTION_URL, form)) {
      void fetch(RUN_ACTION_URL, { method: "POST", body: form, keepalive: true }).catch(() => {});
    }
  }
}

async function sendPending(key: string): Promise<void> {
  const entry = pending.get(key);
  if (entry == null) return;
  pending.delete(key);
  clearTimeout(entry.timer);
  toast.dismiss(entry.toastId);
  const result = await postRunAction(entry.body);
  if (result.error != null) {
    setHidden(key, false);
    toast.error(result.error, { description: entry.row.title });
    return;
  }
  decisionLanded(entry.row, "approve", result.runId, entry.nodeLabels);
}

/**
 * Hides the row now and approves it after {@link UNDO_MS}, unless Undo is
 * pressed first, which brings the row back and calls `onUndo`. A sent
 * approval drops its toast without a word; the run toast takes over. A failed
 * send brings the row back with an error.
 */
export function approveWithUndo(
  row: AttentionRow,
  nodeLabels: Record<string, string> = {},
  onUndo?: () => void,
): void {
  const key = attentionRowState(row);
  if (row.runId == null || row.waitingStep == null || pending.has(key)) return;
  if (!pagehideBound) {
    window.addEventListener("pagehide", flushPending);
    pagehideBound = true;
  }
  setHidden(key, true);
  const toastId = toast(tr("home.console.needsYou.approving", "Approving {{title}}", { title: row.title }), {
    duration: UNDO_MS,
    actions: [{ label: tr("workflow.undo", "Undo"), onClick: () => undoApproval(key) }],
  });
  pending.set(key, {
    row,
    body: { intent: "stepDecision", runId: row.runId, stepId: row.waitingStep.id, decision: "approved" },
    nodeLabels,
    timer: setTimeout(() => void sendPending(key), UNDO_MS),
    toastId,
    onUndo,
  });
}

/** A row's quick action was sent: keep it hidden until the run's state changes. */
export function rowDecided(row: AttentionRow): void {
  setHidden(attentionRowState(row), true);
}

/** Cancels a pending approval and brings its row back. */
export function undoApproval(key: string): void {
  const entry = pending.get(key);
  if (entry == null) return;
  clearTimeout(entry.timer);
  pending.delete(key);
  setHidden(key, false);
  entry.onUndo?.();
}

/** Test-only reset. */
export function resetQuickDecisions(): void {
  for (const entry of pending.values()) clearTimeout(entry.timer);
  pending.clear();
  hidden = EMPTY;
  if (pagehideBound) window.removeEventListener("pagehide", flushPending);
  pagehideBound = false;
}
