/**
 * Pure derivations for the workflow overview panel (right-hand drawer, no node
 * selected): trigger summaries, node ordering, tool chips, run metrics.
 * Kept React-free so vitest covers it directly.
 */

import type {
  CanvasAgent,
  CanvasFileUpload,
  CanvasGraph,
  CanvasHuman,
  CanvasTrigger,
  TriggerDefinition,
} from "~/components/workflow/canvas-model";

import type { RunSummary, ToolAgent, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { formatDurationMs, formatTokenCount } from "~/lib/workflow-view";
import { tr } from "~/lib/tr";
import { formatShortDate } from "~/utils/format";

export function weekdayShort(day: number): string {
  const names = [
    tr("workflow.weekdayShort.sun", "Sun"),
    tr("workflow.weekdayShort.mon", "Mon"),
    tr("workflow.weekdayShort.tue", "Tue"),
    tr("workflow.weekdayShort.wed", "Wed"),
    tr("workflow.weekdayShort.thu", "Thu"),
    tr("workflow.weekdayShort.fri", "Fri"),
    tr("workflow.weekdayShort.sat", "Sat"),
  ];
  return names[day] ?? String(day);
}

export type TriggerDefinitionSummary = { label: string; detail: string | null };

export function clockTime12h(hour: number, minute: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const time = `${h12}:${String(minute).padStart(2, "0")}`;
  return hour < 12
    ? tr("workflow.timeAm", "{{time}} AM", { time })
    : tr("workflow.timePm", "{{time}} PM", { time });
}

function formatTime12h(timeLocal: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(timeLocal);
  if (!m) return timeLocal;
  return clockTime12h(Number(m[1]), Number(m[2]));
}

export function describeTriggerDefinition(def: TriggerDefinition): TriggerDefinitionSummary {
  const kind = def.triggerAddKind;
  if (kind === "webhook") {
    return {
      label: tr("workflow.webhookTrigger", "Webhook trigger"),
      detail: tr("workflow.webhookTriggerDesc", "Runs when the webhook URL is called"),
    };
  }
  if (kind === "file_upload") {
    return {
      label: tr("workflow.fileUploadTrigger", "File upload trigger"),
      detail: tr("workflow.fileUploadTriggerDesc", "Runs when a file is uploaded"),
    };
  }
  if (kind === "manual") {
    return {
      label: tr("workflow.manualTrigger", "Manual trigger"),
      detail: tr("workflow.manualTriggerDesc", "Runs when you start it from Run mode"),
    };
  }
  if (kind === "api") {
    return {
      label: tr("workflow.apiTrigger", "API trigger"),
      detail: tr("workflow.apiTriggerDesc", "Runs when the invoke endpoint is called"),
    };
  }
  if (kind === "event") {
    return {
      label: tr("workflow.triggerSummary.onEvent", "On {{provider}} {{event}}", {
        provider: def.eventProvider ?? tr("workflow.triggerSummary.provider", "provider"),
        event: def.eventName ?? tr("workflow.triggerSummary.event", "event"),
      }),
      detail: def.eventRepoFilter ?? null,
    };
  }
  if (kind === "schedule") {
    const hasFields =
      def.scheduleTimeLocal != null ||
      def.scheduleRepeat != null ||
      (def.scheduleWeekdays?.length ?? 0) > 0 ||
      def.scheduleDayOfMonth != null;
    if (!hasFields && def.cronExpression) {
      return {
        label: tr("workflow.triggerSummary.onSchedule", "On a schedule"),
        detail: def.cronExpression,
      };
    }
    const time = formatTime12h(def.scheduleTimeLocal ?? "09:00");
    const detail = def.scheduleTimezone ?? null;
    if (def.scheduleRepeat === "monthly") {
      return {
        label: tr("workflow.triggerSummary.monthly", "Monthly on day {{day}} at {{time}}", {
          day: def.scheduleDayOfMonth ?? 1,
          time,
        }),
        detail,
      };
    }
    const days = [...(def.scheduleWeekdays ?? [])].sort((a, b) => a - b);
    if (days.length === 0) {
      return { label: tr("workflow.triggerSummary.weekly", "Weekly at {{time}}", { time }), detail };
    }
    if (days.length === 7) {
      return { label: tr("workflow.triggerSummary.everyDay", "Every day at {{time}}", { time }), detail };
    }
    if (days.length === 5 && days.every((d, i) => d === i + 1)) {
      return {
        label: tr("workflow.triggerSummary.everyWeekday", "Every weekday at {{time}}", { time }),
        detail,
      };
    }
    const names = days.map(weekdayShort).join(", ");
    return {
      label: tr("workflow.triggerSummary.everyDays", "Every {{days}} at {{time}}", { days: names, time }),
      detail,
    };
  }
  return { label: tr("workflow.triggerLabel", "Trigger"), detail: null };
}

export type PrimaryTriggerSummary = {
  triggerId: string;
  definitionId: string;
  summary: TriggerDefinitionSummary;
  /** Configured definitions beyond the primary one, across all trigger nodes. */
  extraCount: number;
};

export function primaryTriggerSummary(triggers: CanvasTrigger[]): PrimaryTriggerSummary | null {
  const configured: { triggerId: string; def: TriggerDefinition }[] = [];
  for (const t of triggers) {
    for (const d of t.definitions) {
      if (d.triggerAddKind != null) configured.push({ triggerId: t.id, def: d });
    }
  }
  const first = configured[0];
  if (!first) return null;
  return {
    triggerId: first.triggerId,
    definitionId: first.def.id,
    summary: describeTriggerDefinition(first.def),
    extraCount: configured.length - 1,
  };
}

/**
 * The trigger node still waiting for a kind, plus the definition the inspector's
 * kind picker should open on. Only meaningful when `primaryTriggerSummary` is
 * null (nothing configured anywhere) — that is the state a brand-new draft opens
 * in, and the Start section points at this node instead of telling the user to
 * drag a trigger they already have.
 */
export function unconfiguredTriggerTarget(
  triggers: CanvasTrigger[],
): { triggerId: string; definitionId: string } | null {
  for (const t of triggers) {
    if (t.definitions.some((d) => d.triggerAddKind != null)) continue;
    const def = t.definitions[0];
    if (def) return { triggerId: t.id, definitionId: def.id };
  }
  return null;
}

export type OverviewNode =
  | { kind: "trigger"; node: CanvasTrigger }
  | { kind: "agent"; node: CanvasAgent }
  | { kind: "human"; node: CanvasHuman }
  | { kind: "file_upload"; node: CanvasFileUpload };

/** Flow order: BFS from trigger nodes along edges; unreachable nodes appended last. */
export function orderNodesForOverview(graph: CanvasGraph): OverviewNode[] {
  const humans = graph.humans ?? [];
  const fileUploads = graph.fileUploads ?? [];
  const byKey = new Map<string, OverviewNode>();
  for (const t of graph.triggers) byKey.set(`trigger:${t.id}`, { kind: "trigger", node: t });
  for (const a of graph.agents) byKey.set(`agent:${a.id}`, { kind: "agent", node: a });
  for (const h of humans) byKey.set(`human:${h.id}`, { kind: "human", node: h });
  for (const f of fileUploads) byKey.set(`file_upload:${f.id}`, { kind: "file_upload", node: f });

  const ordered: OverviewNode[] = [];
  const seen = new Set<string>();
  const queue = graph.triggers.map((t) => `trigger:${t.id}`);
  for (const key of queue) seen.add(key);
  while (queue.length > 0) {
    const key = queue.shift()!;
    const entry = byKey.get(key);
    if (entry) ordered.push(entry);
    const sep = key.indexOf(":");
    const kind = key.slice(0, sep);
    const id = key.slice(sep + 1);
    for (const e of graph.edges) {
      if (e.fromKind !== kind || e.fromId !== id) continue;
      const next = `${e.toKind}:${e.toId}`;
      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
  for (const [key, entry] of byKey) {
    if (!seen.has(key)) ordered.push(entry);
  }
  return ordered;
}

export type WorkflowToolChip = { provider: string; connected: boolean };

/** Distinct connector providers across every bound tool agent with >=1 enabled tool. */
export function collectWorkflowTools(
  agents: CanvasAgent[],
  toolAgents: ToolAgent[],
  connectedProviders: string[] | null,
): WorkflowToolChip[] {
  const byId = new Map(toolAgents.map((ta) => [ta.id, ta]));
  const connected = connectedProviders != null ? new Set(connectedProviders) : null;
  const providers = new Set<string>();
  for (const agent of agents) {
    if (agent.agentId == null) continue;
    const ta = byId.get(agent.agentId);
    if (!ta) continue;
    const enabled = new Set(agent.enabledToolIds ?? []);
    if (!ta.toolIds.some((toolId) => enabled.has(toolId))) continue;
    for (const p of ta.providers) providers.add(p);
  }
  return [...providers]
    .sort((a, b) => a.localeCompare(b))
    .map((provider) => ({ provider, connected: connected?.has(provider) ?? true }));
}

export function formatRunTimestamp(nowMs: number, thenMs: number, timeZone: string): string {
  const diff = Math.max(0, nowMs - thenMs);
  const minute = 60_000;
  const hour = 3_600_000;
  const day = 86_400_000;
  if (diff < minute) return tr("workflow.time.justNow", "Just now");
  if (diff < hour) {
    return tr("workflow.time.minutesAgo", "{{count}}m ago", { count: Math.floor(diff / minute) });
  }
  if (diff < day) {
    return tr("workflow.time.hoursAgo", "{{count}}h ago", { count: Math.floor(diff / hour) });
  }
  if (diff < 2 * day) return tr("common.yesterday", "Yesterday");
  return formatShortDate(thenMs, timeZone);
}

export type RunMetrics = {
  timeLabel: string | null;
  durationLabel: string | null;
  tokensLabel: string | null;
  costLabel: string | null;
  nodesLabel: string;
};

/** Minimal fields a `runDraft`/`retryRun` action response carries — the shared
 *  shape both call sites hand to `sessionRunSummary` (see its docstring). */
export type SessionRunSeed = {
  runId: string;
  status?: WorkflowRunStatus;
  workflowId: string;
  versionNumber: number;
  createdBy: string;
  createdByName: string | null;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
};

/** Build a provisional `RunSummary` for the Last Run card from a just-started
 *  (or just-retried) run. Both the `runDraft` and `retryRun` actions only
 *  ever return `RunResponse` fields — this backfills the `RunSummary`-only
 *  fields with values that are true of a run that has just been enqueued: no
 *  nodes have finished yet and no duration/usage has accrued. `nodeCount` is
 *  the one field neither action response can supply, so callers pass in what
 *  they know locally. Trigger type is hardcoded "api" for both paths — the
 *  backend hardcodes `TriggerType.API` for `POST /workflow-drafts/{id}/runs`
 *  (see workflow_draft/service.py), and a retry re-runs the same enqueue
 *  path. */
export function sessionRunSummary(run: SessionRunSeed, nodeCount: number): RunSummary {
  return {
    id: run.runId,
    workflowId: run.workflowId,
    // A just-enqueued run has no ordinal until the backend lists it; 0 makes
    // the label fall back to the run ref rather than claim "Run 0".
    runNumber: 0,
    versionNumber: run.versionNumber,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: run.status ?? "pending",
    triggerType: "api",
    input: null,
    nodeCount,
    succeededCount: 0,
    failedCount: 0,
    durationMs: null,
    totalTokens: null,
    totalCost: null,
    createdBy: run.createdBy,
    createdByName: run.createdByName,
    createdAt: run.createdAt,
    startedAt: run.startedAt,
    completedAt: run.completedAt,
  };
}

/** Run summary with `status` applied; a succeeded run reconciles node counts
 *  (engine semantics: succeeded means every node succeeded). */
export function withRunStatus(run: RunSummary, status: WorkflowRunStatus): RunSummary {
  if (run.status === status) return run;
  if (status === "succeeded") {
    return { ...run, status, succeededCount: run.nodeCount, failedCount: 0 };
  }
  return { ...run, status };
}

/** Status rendering reuses `runStatusChip` from `~/lib/workflow-view` - not duplicated here. */
export function formatRunMetrics(run: RunSummary, nowMs: number, timeZone: string): RunMetrics {
  return {
    timeLabel: run.createdAt ? formatRunTimestamp(nowMs, run.createdAt, timeZone) : null,
    durationLabel: run.durationMs != null ? formatDurationMs(run.durationMs) : null,
    tokensLabel:
      run.totalTokens != null
        ? tr("workflow.tokensValue", "{{tokens}} tokens", { tokens: formatTokenCount(run.totalTokens) })
        : null,
    costLabel: run.totalCost != null ? `$${run.totalCost.toFixed(4)}` : null,
    nodesLabel: tr("workflow.nodesProgress", "{{done}}/{{total}} nodes", {
      done: run.succeededCount,
      total: run.nodeCount,
    }),
  };
}
