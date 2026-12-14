
import type {
  RunEvent,
  RunStepAction,
  RunStepActionStatus,
  WorkflowDefinition,
  WorkflowRunStatus,
} from "~/lib/workflows.mappers";
import { tr } from "~/lib/tr";

// ─────────────────────────────────────────────────────────────────────────────
// Definition nodes
// ─────────────────────────────────────────────────────────────────────────────

export type DefinitionEdge = {
  to: string;
  label?: string | null;
  output_format?: string | null;
};

export type DefinitionNode = {
  id: string;
  type: string;
  trigger_types?: string[];
  cron_expression?: string;
  agent_id?: string;
  items_path?: string;
  merge_strategy?: string;
  workflow_id?: string;
  prompt?: string;
  prompt_override?: string;
  output_format?: string;
  edges: DefinitionEdge[];
  on_error_edge: { to: string } | null;
};

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function parseEdges(value: unknown): DefinitionEdge[] {
  if (!Array.isArray(value)) return [];
  const edges: DefinitionEdge[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item == null) continue;
    const raw = item as Record<string, unknown>;
    const to = asString(raw.to);
    if (!to) continue;
    edges.push({
      to,
      label: asString(raw.label) ?? null,
      output_format: asString(raw.output_format) ?? null,
    });
  }
  return edges;
}

export function parseDefinitionNodes(definition: WorkflowDefinition | null | undefined): DefinitionNode[] {
  const rawNodes = definition?.nodes;
  if (!Array.isArray(rawNodes)) return [];
  const nodes: DefinitionNode[] = [];
  for (const item of rawNodes) {
    if (typeof item !== "object" || item == null) continue;
    const raw = item as Record<string, unknown>;
    const id = asString(raw.id);
    const type = asString(raw.type);
    if (!id || !type) continue;
    const onError =
      typeof raw.on_error_edge === "object" && raw.on_error_edge != null
        ? asString((raw.on_error_edge as Record<string, unknown>).to)
        : undefined;
    const triggerTypes = Array.isArray(raw.trigger_types)
      ? raw.trigger_types.filter((k): k is string => typeof k === "string" && k.length > 0)
      : asString(raw.trigger_type)
        ? [asString(raw.trigger_type)!]
        : undefined;
    nodes.push({
      id,
      type,
      trigger_types: triggerTypes,
      cron_expression: asString(raw.cron_expression),
      agent_id: asString(raw.agent_id),
      items_path: asString(raw.items_path),
      merge_strategy: asString(raw.merge_strategy),
      workflow_id: asString(raw.workflow_id),
      prompt: asString(raw.prompt),
      prompt_override: asString(raw.prompt_override),
      output_format: asString(raw.output_format),
      edges: parseEdges(raw.edges),
      on_error_edge: onError ? { to: onError } : null,
    });
  }
  return nodes;
}

export function truncateId(id: string, length = 8): string {
  return id.length > length ? `${id.slice(0, length)}…` : id;
}

export function runNumberLabel(runNumber: number | null | undefined): string {
  return runNumber != null && runNumber > 0
    ? tr("workflow.runN", "Run {{n}}", { n: runNumber })
    : tr("workflow.run", "Run");
}

export const NODE_TYPE_LABEL: Record<string, string> = {
  get trigger() {
    return tr("workflow.trigger", "Trigger");
  },
  get agent() {
    return tr("workflow.agent", "Agent");
  },
  get condition() {
    return tr("workflow.condition", "Condition");
  },
  get loop() {
    return tr("workflow.loop", "Loop");
  },
  get checkpoint() {
    return tr("workflow.checkpoint", "Checkpoint");
  },
  get file_upload() {
    return tr("workflow.fileUpload", "File upload");
  },
  get file_download() {
    return tr("workflow.fileDownload", "Download file");
  },
  get sub_workflow() {
    return tr("workflow.subWorkflow", "Sub-workflow");
  },
};

export function stepDisplayName(
  step: { nodeType?: string | null; agentName?: string | null },
  nodeName?: string | null,
): string {
  return nodeName?.trim() || step.agentName?.trim() || NODE_TYPE_LABEL[step.nodeType ?? ""] || tr("workflow.step.fallback", "Step");
}

export function nodeSummaryLine(node: DefinitionNode): string {
  switch (node.type) {
    case "trigger": {
      const kinds = node.trigger_types ?? [];
      if (kinds.length === 0) return "trigger";
      const labels = kinds.map((k) =>
        k === "cron" && node.cron_expression ? `cron · ${node.cron_expression}` : `${k} trigger`,
      );
      return labels.join(" + ");
    }
    case "agent":
      return node.agent_id ? `agent ${truncateId(node.agent_id)}` : "agent";
    case "condition": {
      const routes = node.edges.length;
      return `${routes} route${routes === 1 ? "" : "s"}`;
    }
    case "loop":
      return node.items_path ? `items ${node.items_path}` : "loop";
    case "sub_workflow":
      return node.workflow_id ? `workflow ${truncateId(node.workflow_id)}` : "sub-workflow";
    case "checkpoint":
      return node.prompt ? node.prompt : "awaits approval";
    default:
      return node.type;
  }
}

/** Outgoing edge summary: `→ n2, n3` (empty string when the node has no edges). */
export function nodeEdgesLine(node: DefinitionNode): string {
  if (node.edges.length === 0) return "";
  return `→ ${node.edges.map((e) => e.to).join(", ")}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// Run status + metric formatting
// ─────────────────────────────────────────────────────────────────────────────

export const TERMINAL_RUN_STATUSES: ReadonlySet<WorkflowRunStatus> = new Set([
  "succeeded",
  "failed",
  "cancelled",
  "rejected",
]);

export function isTerminalRunStatus(status: WorkflowRunStatus): boolean {
  return TERMINAL_RUN_STATUSES.has(status);
}

export type RunStatusChip = {
  label: string;
  color: string;
  bg: string;
  border: string;
};

const RUN_STATUS_CHIPS: Record<WorkflowRunStatus, RunStatusChip> = {
  pending: {
    label: "Pending",
    color: "var(--accent-blue)",
    bg: "var(--accent-blue-tint)",
    border: "color-mix(in srgb, var(--accent-blue) 28%, transparent)",
  },
  running: {
    label: "Running",
    color: "var(--accent-blue)",
    bg: "var(--accent-blue-tint)",
    border: "color-mix(in srgb, var(--accent-blue) 28%, transparent)",
  },
  waiting: {
    label: "Waiting",
    color: "var(--accent-dark-yellow)",
    bg: "var(--accent-yellow-tint)",
    border: "color-mix(in srgb, var(--accent-yellow) 35%, transparent)",
  },
  succeeded: {
    label: "Succeeded",
    color: "var(--accent-green)",
    bg: "var(--accent-green-tint)",
    border: "color-mix(in srgb, var(--accent-green) 20%, transparent)",
  },
  failed: {
    label: "Failed",
    color: "var(--accent-red)",
    bg: "var(--accent-red-tint)",
    border: "color-mix(in srgb, var(--accent-red) 20%, transparent)",
  },
  cancelled: {
    label: "Cancelled",
    color: "var(--text-muted)",
    bg: "var(--bg-tertiary)",
    border: "var(--bg-tertiary)",
  },
  rejected: {
    label: "Rejected",
    color: "var(--accent-red)",
    bg: "var(--accent-red-tint)",
    border: "color-mix(in srgb, var(--accent-red) 20%, transparent)",
  },
};

/** How much of the chip's colour a mark takes over its tint, for the fill and the edge. */
export type RunMarkStrength = { fill: number; edge: number };

/** Timeline bars carry their step's name, so they stay a light tint the text reads on. */
export const TIMELINE_MARK: RunMarkStrength = { fill: 14, edge: 30 };

/** Chart marks are small and carry no text, so they take more of the colour to read at a glance. */
export const CHART_MARK: RunMarkStrength = { fill: 45, edge: 60 };

/**
 * A run state drawn as a mark (a timeline bar, a chart bar): the chip's tint
 * deepened toward its colour, with an edge in that colour.
 */
export function runStatusMark(
  chip: RunStatusChip,
  strength: RunMarkStrength = TIMELINE_MARK,
): { fill: string; edge: string } {
  return {
    fill: `color-mix(in srgb, ${chip.color} ${strength.fill}%, ${chip.bg})`,
    edge: `color-mix(in srgb, ${chip.color} ${strength.edge}%, transparent)`,
  };
}

export function runStatusChip(status: WorkflowRunStatus): RunStatusChip {
  const known = status in RUN_STATUS_CHIPS ? status : "pending";
  const chip = RUN_STATUS_CHIPS[known];
  return { ...chip, label: tr(`runStatus.${known}`, chip.label) };
}

const NO_OUTPUT_CHIP: RunStatusChip = {
  label: "No output",
  color: "var(--text-muted)",
  bg: "var(--bg-tertiary)",
  border: "var(--bg-tertiary)",
};

export function runStepActionStatusChip(status: RunStepActionStatus): RunStatusChip {
  if (status === "succeeded" || status === "failed") return runStatusChip(status);
  return { ...NO_OUTPUT_CHIP, label: tr("workflow.step.noOutput", "No output") };
}

export function validDurationMs(run: { durationMs?: number | null }): number | null {
  const ms = run.durationMs;
  return typeof ms === "number" && Number.isFinite(ms) && ms >= 0 ? ms : null;
}

export function formatDurationMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "-";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  // toFixed rounds 59.95..59.99 up to "60.0s" - those belong in the minutes branch.
  if (seconds < 60 && Math.round(seconds * 10) < 600) return `${seconds.toFixed(1)}s`;

  // Whole seconds from here up, so a minute can never render "60s".
  const total = Math.round(seconds);
  if (total < 3600) {
    const minutes = Math.floor(total / 60);
    const rest = total % 60;
    return rest > 0 ? `${minutes}m ${rest}s` : `${minutes}m`;
  }
  if (total < 86_400) {
    const totalMinutes = Math.round(total / 60);
    // 23h 59m 30s and up round to a whole day rather than to "24h".
    if (totalMinutes >= 1440) return "1d";
    const hours = Math.floor(totalMinutes / 60);
    const rest = totalMinutes % 60;
    return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
  }
  const totalHours = Math.round(total / 3600);
  const days = Math.floor(totalHours / 24);
  const rest = totalHours % 24;
  return rest > 0 ? `${days}d ${rest}h` : `${days}d`;
}

export function formatTokenCount(tokens: number | null | undefined): string {
  if (tokens == null || !Number.isFinite(tokens)) return "-";
  return tokens.toLocaleString("en-US");
}

export function formatCost(cost: number | null | undefined): string {
  if (cost == null || !Number.isFinite(cost)) return "-";
  if (cost === 0) return "$0.00";
  return cost < 1 ? `$${cost.toFixed(4)}` : `$${cost.toFixed(2)}`;
}

export function findWaitingStep<S extends { status: WorkflowRunStatus }>(
  steps: readonly S[],
): S | null {
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    if (steps[i].status === "waiting") return steps[i];
  }
  return null;
}

export function stepForNode<S extends { nodeId: string }>(steps: readonly S[], nodeId: string): S | null {
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i].nodeId === nodeId) return steps[i];
  }
  return null;
}

export function nodeRunStatus(
  steps: readonly { nodeId: string; status: WorkflowRunStatus }[],
  nodeId: string,
): WorkflowRunStatus | null {
  return stepForNode(steps, nodeId)?.status ?? null;
}

export function parseLoopItemCount(outputData: string | null | undefined): number | null {
  if (!outputData) return null;
  try {
    const parsed: unknown = JSON.parse(outputData);
    return Array.isArray(parsed) ? parsed.length : null;
  } catch {
    return null;
  }
}

export type ApprovalDecision = {
  decision: "approved" | "rejected";
  comment: string | null;
  decidedBy: string | null;
};

export function parseApprovalDecision(outputData: string | null | undefined): ApprovalDecision | null {
  if (!outputData) return null;
  try {
    const parsed: unknown = JSON.parse(outputData);
    if (typeof parsed !== "object" || parsed == null) return null;
    const raw = parsed as Record<string, unknown>;
    if (raw.decision !== "approved" && raw.decision !== "rejected") return null;
    return {
      decision: raw.decision,
      comment: typeof raw.comment === "string" && raw.comment.length > 0 ? raw.comment : null,
      decidedBy: typeof raw.decided_by === "string" && raw.decided_by.length > 0 ? raw.decided_by : null,
    };
  } catch {
    return null;
  }
}

/**
 * Payload redaction for a checkpoint envelope: the decision record
 * `{decision, comment, decided_by}` is governance, not telemetry, so it
 * survives payload hiding; `upstream_input` (the reviewed content) is dropped.
 * Null when the payload carries no decision - the caller redacts to nothing.
 */
export function redactApprovalEnvelope(outputData: string | null | undefined): string | null {
  const decision = parseApprovalDecision(outputData);
  if (decision == null) return null;
  return JSON.stringify({
    decision: decision.decision,
    ...(decision.comment != null ? { comment: decision.comment } : {}),
    ...(decision.decidedBy != null ? { decided_by: decision.decidedBy } : {}),
  });
}

/**
 * Event meta keys that can carry run payload rather than governance metadata.
 *
 * `step_attempt_failed` puts up to 500 characters of the raw exception message
 * in `meta.error`, and provider or tool errors routinely echo the request that
 * caused them - so "events are payload-free by construction" holds for the
 * governance kinds but not for this one. Everything else in meta is ids,
 * counts, decisions and human comments, which are exactly what redaction is
 * meant to preserve.
 */
const PAYLOAD_EVENT_META_KEYS = ["error"] as const;

/** Drop the payload-bearing keys from one event's meta, keeping the rest. */
export function redactRunEvent(event: RunEvent): RunEvent {
  const carries = PAYLOAD_EVENT_META_KEYS.some((key) => key in event.meta);
  if (!carries) return event;
  const meta: Record<string, unknown> = { ...event.meta };
  for (const key of PAYLOAD_EVENT_META_KEYS) delete meta[key];
  return { ...event, meta };
}

export function redactRunEvents(events: readonly RunEvent[]): RunEvent[] {
  return events.map(redactRunEvent);
}

/**
 * Strip a tool call's payload while keeping the fact of the call.
 *
 * Design doc 8c, the locked rule: tool name, sequence, call id, outcome and
 * timing are metadata and survive redaction exactly as a governance decision
 * does - a viewer without payload access must still see that this agent called
 * `send_email` three times. Only `arguments` and `output` are payload.
 */
export function redactRunAction(action: RunStepAction): RunStepAction {
  return action.arguments == null && action.output == null
    ? action
    : { ...action, arguments: null, output: null };
}

/**
 * Display label for a decision's `decided_by` id: only the run's creator can
 * decide today, so an id equal to `createdBy` resolves to `createdByName`.
 * A bridge until run events carry a resolved `actor_name` (Slice B).
 */
export function decidedByLabel(
  decidedBy: string | null,
  run: { createdBy: string; createdByName: string | null } | null | undefined,
): string | null {
  if (decidedBy == null || run == null || decidedBy !== run.createdBy) return null;
  return run.createdByName;
}
