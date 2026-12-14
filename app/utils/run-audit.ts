
import type { LaneRow } from "~/utils/run-lanes";
import { laneRows } from "~/utils/run-lanes";
import type { RunDetail, RunEvent, RunStepAction, RunStepDetail } from "~/lib/workflows.mappers";
import { tr } from "~/lib/tr";

export type AuditEntryKind =
  | "action"
  | "decision"
  | "upload"
  | "rerun"
  | "attempt"
  | "enqueued"
  | "cancelled"
  | "retried";

export type AuditTone = "neutral" | "warn" | "error";

export type AuditEntry = {
  id: string;
  kind: AuditEntryKind;
  atMs: number;
  nodeId: string | null;
  stepId: string | null;
  label: string;
  actor: string | null;
  note: string | null;
  tone: AuditTone;
};

const RUN_SCOPED_KINDS = new Set(["run_enqueued", "run_cancelled", "run_retried", "checkpoint_rerun"]);

function metaString(meta: Record<string, unknown>, key: string): string | null {
  const value = meta[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function metaNumber(meta: Record<string, unknown>, key: string): number | null {
  const value = meta[key];
  return typeof value === "number" ? value : null;
}

function actorName(event: RunEvent, run: Pick<RunDetail, "createdBy" | "createdByName">): string | null {
  if (event.actorName != null && event.actorName.length > 0) return event.actorName;
  if (event.actorId == null) return null;
  return event.actorId === run.createdBy ? run.createdByName : null;
}

export function auditEntryFromEvent(
  event: RunEvent,
  run: Pick<RunDetail, "createdBy" | "createdByName">,
): AuditEntry | null {
  const actor = actorName(event, run);
  const base = {
    id: `event:${event.id}`,
    atMs: event.createdAt,
    nodeId: event.nodeId,
    stepId: null,
    actor,
  };

  switch (event.kind) {
    case "checkpoint_decision": {
      const decision = event.meta.decision;
      if (decision !== "approved" && decision !== "rejected") return null;
      return {
        ...base,
        kind: "decision",
        label:
          decision === "approved"
            ? tr("workflow.step.approved", "approved")
            : tr("workflow.step.rejected", "rejected"),
        note: metaString(event.meta, "comment"),
        tone: decision === "rejected" ? "warn" : "neutral",
      };
    }
    case "checkpoint_file_uploaded":
    case "checkpoint_file_saved":
      return {
        ...base,
        kind: "upload",
        label:
          event.kind === "checkpoint_file_saved"
            ? tr("workflow.audit.fileSaved", "file saved")
            : tr("workflow.audit.fileUploaded", "file uploaded"),
        note: metaString(event.meta, "filename"),
        tone: "neutral",
      };
    case "checkpoint_rerun": {
      const nodeIds = Array.isArray(event.meta.node_ids) ? event.meta.node_ids : [];
      return {
        ...base,
        kind: "rerun",
        label: tr("workflow.audit.reran", {
          count: nodeIds.length,
          defaultValue_one: "re-ran {{count}} upstream step",
          defaultValue: "re-ran {{count}} upstream steps",
        }),
        note: tr("workflow.audit.priorDiscarded", "prior outputs discarded"),
        tone: "warn",
      };
    }
    case "run_enqueued":
      return { ...base, kind: "enqueued", label: tr("workflow.audit.runQueued", "run queued"), note: null, tone: "neutral" };
    case "run_cancelled":
      return { ...base, kind: "cancelled", label: tr("workflow.audit.runCancelled", "run cancelled"), note: null, tone: "warn" };
    case "run_retried": {
      const label =
        event.meta.mode === "full"
          ? tr("workflow.audit.retriedFull", "retried (full)")
          : tr("workflow.audit.retriedResume", "retried (resume)");
      return { ...base, kind: "retried", label, note: null, tone: "neutral" };
    }
    case "step_attempt_failed": {
      const attempt = metaNumber(event.meta, "attempt");
      return {
        ...base,
        kind: "attempt",
        label:
          attempt != null
            ? tr("workflow.audit.attemptNFailed", "attempt {{n}} failed", { n: attempt })
            : tr("workflow.audit.attemptFailed", "attempt failed"),
        note: metaString(event.meta, "error"),
        tone: "error",
      };
    }
    default:
      return { ...base, kind: "attempt", label: event.kind, note: null, tone: "neutral" };
  }
}

export function auditEntryFromAction(action: RunStepAction): AuditEntry {
  return {
    id: `action:${action.id}`,
    kind: "action",
    atMs: action.createdAt,
    nodeId: action.nodeId,
    stepId: action.stepId,
    label: `${action.toolName}()`,
    actor: null,
    note:
      action.error ??
      (action.status === "no_output" ? tr("workflow.audit.noOutput", "no output") : null),
    tone: action.status === "failed" ? "error" : action.status === "no_output" ? "warn" : "neutral",
  };
}

export function auditEntrySentence(entry: AuditEntry): string {
  const what =
    entry.kind === "action"
      ? entry.label
      : entry.label.charAt(0).toUpperCase() + entry.label.slice(1);
  const who = entry.actor != null ? tr("workflow.audit.byActor", " by {{name}}", { name: entry.actor }) : "";
  const detail = entry.note != null ? `: ${entry.note}` : "";
  return `${what}${who}${detail}`;
}

export type AuditSource = Pick<
  RunDetail,
  "steps" | "events" | "actions" | "createdBy" | "createdByName"
>;

function byTime(a: AuditEntry, b: AuditEntry): number {
  return a.atMs - b.atMs;
}

export function auditEntries(run: AuditSource): AuditEntry[] {
  const entries: AuditEntry[] = [];
  for (const event of run.events) {
    const entry = auditEntryFromEvent(event, run);
    if (entry != null) entries.push(entry);
  }
  for (const action of run.actions) entries.push(auditEntryFromAction(action));
  return entries.sort(byTime);
}

export function runScopedEntries(run: AuditSource): AuditEntry[] {
  const kinds = new Set(
    run.events.filter((e) => RUN_SCOPED_KINDS.has(e.kind)).map((e) => `event:${e.id}`),
  );
  return auditEntries(run).filter((entry) => kinds.has(entry.id) || entry.nodeId == null);
}

function stepAt(steps: readonly RunStepDetail[], atMs: number): RunStepDetail | null {
  if (steps.length === 0) return null;
  let match = steps[0];
  for (const step of steps) {
    if (step.startedAt != null && step.startedAt <= atMs) match = step;
  }
  return match;
}

export function entriesByStep(run: AuditSource): Map<string, AuditEntry[]> {
  const runScoped = new Set(runScopedEntries(run).map((e) => e.id));
  const stepIds = new Set(run.steps.map((s) => s.id));

  const byNode = new Map<string, RunStepDetail[]>();
  for (const step of run.steps) {
    const existing = byNode.get(step.nodeId);
    if (existing == null) byNode.set(step.nodeId, [step]);
    else existing.push(step);
  }

  const out = new Map<string, AuditEntry[]>();
  for (const entry of auditEntries(run)) {
    if (runScoped.has(entry.id)) continue;
    const target =
      entry.stepId != null && stepIds.has(entry.stepId)
        ? entry.stepId
        : entry.nodeId != null
          ? (stepAt(byNode.get(entry.nodeId) ?? [], entry.atMs)?.id ?? null)
          : null;
    if (target == null) continue;
    const bucket = out.get(target);
    if (bucket == null) out.set(target, [entry]);
    else bucket.push(entry);
  }
  return out;
}

export type StepRecords = {
  actions: RunStepAction[];
  decision: AuditEntry | null;
  failedAttempts: AuditEntry[];
};

export function stepRecords(run: AuditSource, stepId: string): StepRecords {
  const entries = entriesByStep(run).get(stepId) ?? [];
  const actionsById = new Map(run.actions.map((action) => [`action:${action.id}`, action]));
  return {
    actions: entries
      .map((entry) => actionsById.get(entry.id))
      .filter((action): action is RunStepAction => action != null)
      .sort((a, b) => a.sequence - b.sequence),
    decision: entries.filter((entry) => entry.kind === "decision").at(-1) ?? null,
    failedAttempts: entries.filter((entry) => entry.kind === "attempt" && entry.tone === "error"),
  };
}

type AuditRow =
  | ({ type: "step"; key: string } & LaneRow)
  | { type: "event"; key: string; entry: AuditEntry };

export function auditRows(
  run: RunDetail,
  expandedLoops: ReadonlySet<string>,
): AuditRow[] {
  const steps = laneRows(run.steps, expandedLoops).map(
    (row, index): AuditRow => ({ ...row, type: "step", key: `${row.step.id}:${row.depth}:${index}` }),
  );
  const events = runScopedEntries(run);
  if (events.length === 0) return steps;

  const rows: AuditRow[] = [];
  let cursor = 0;
  for (const entry of events) {
    while (cursor < steps.length) {
      const row = steps[cursor];
      const startedAt = row.type === "step" ? row.step.startedAt : null;
      if (startedAt != null && startedAt > entry.atMs) break;
      rows.push(row);
      cursor += 1;
    }
    rows.push({ type: "event", key: `event-row:${entry.id}`, entry });
  }
  for (; cursor < steps.length; cursor += 1) rows.push(steps[cursor]);
  return rows;
}

export function stepSubtitle(
  step: Pick<RunStepDetail, "model" | "agentName">,
  label: string,
): string | null {
  const subtitle = step.model ?? step.agentName;
  if (subtitle == null) return null;
  return subtitle.trim().toLowerCase() === label.trim().toLowerCase() ? null : subtitle;
}
