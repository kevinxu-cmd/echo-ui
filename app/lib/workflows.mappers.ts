/**
 * Pure snake_case → camelCase mappers for the Workflow domain (`/workflows`,
 * `/workflow-drafts`, `/runs`). Kept free of server imports so vitest can cover
 * them directly; `workflows.server.ts` re-exports everything alongside the fetchers.
 * Shapes mirror `ai/internals/workflows.md`.
 */

import type { WorkflowGraphShape } from "~/components/workflow/workflow-graph-thumbnail-layout";

export type WorkflowVisibility = "personal" | "team_level" | "org_level" | "community";

export const RUN_STATUS_NAMES = [
  "succeeded",
  "failed",
  "running",
  "waiting",
  "cancelled",
  "rejected",
  "pending",
] as const;

export type WorkflowRunStatus = (typeof RUN_STATUS_NAMES)[number];

export type WorkflowTriggerType =
  | "api"
  | "cron"
  | "webhook"
  | "manual"
  | "file_upload"
  | "event";

/** DAG definition payload — opaque to the library page; the canvas (pieces 2–3) types nodes. */
export type WorkflowDefinition = Record<string, unknown>;

// ─────────────────────────────────────────────────────────────────────────────
// FastAPI wire shapes (snake_case)
// ─────────────────────────────────────────────────────────────────────────────

/** Topology-only projection for the library card thumbnail; `edges` are index pairs. */
export type FastApiWorkflowGraphShape = {
  nodes: { type: string }[];
  edges: number[][];
};

export type FastApiWorkflowSummary = {
  id: string;
  name: string;
  description: string | null;
  icon_name: string | null;
  visibility: WorkflowVisibility;
  team_ids: string[];
  node_count: number;
  // Optional so a backend that has not been restarted yet degrades to an empty
  // list rather than breaking the library.
  trigger_kinds?: string[];
  connector_providers?: string[];
  agent_names?: string[];
  graph_shape?: FastApiWorkflowGraphShape | null;
  cron_expression?: string | null;
  cron_timezone?: string | null;
  run_count: number;
  last_run_at: string | null;
  active_version_id: string | null;
  active_version_number?: number | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  can_write?: boolean;
  /** Draft this workflow was published from, when it still exists (owner's Edit jumps here). */
  source_draft_id?: string | null;
  pinned?: boolean;
  org_name?: string | null;
  delist_listing_id?: string | null;
  listing_source_id?: string | null;
};

export type FastApiWorkflowVersion = {
  id: string;
  version_number: number;
  definition: WorkflowDefinition;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
};

export type FastApiWorkflowDetail = FastApiWorkflowSummary & {
  active_version: FastApiWorkflowVersion | null;
  /** Set when the active version's trigger is webhook; url is the stable endpoint. */
  has_webhook_token?: boolean;
  webhook_url?: string | null;
  webhook_token_redacted?: string | null;
  /** Authenticated invoke URL — JWT / API key. */
  runs_url?: string | null;
};

/** Publish response — WorkflowSummary plus the one-time webhook token surface. */
export type FastApiPublishedWorkflow = FastApiWorkflowSummary & {
  has_webhook_token?: boolean;
  webhook_url?: string | null;
  /** Plaintext capability token — present ONLY in the response that minted it. */
  webhook_token?: string | null;
  webhook_token_redacted?: string | null;
  runs_url?: string | null;
};

export type FastApiWebhookTokenResponse = {
  webhook_token: string;
  webhook_url: string;
  created_at: string;
};

export type FastApiWorkflowDraftSummary = {
  id: string;
  org_id: string;
  created_by: string;
  created_by_name: string | null;
  name: string;
  icon_name: string | null;
  node_count: number;
  trigger_kinds?: string[];
  cron_expression?: string | null;
  cron_timezone?: string | null;
  connector_providers?: string[];
  agent_names?: string[];
  visibility: WorkflowVisibility;
  team_ids: string[];
  head_version_id: string | null;
  next_version_number: number;
  created_at: string;
  updated_at: string;
};

export type FastApiWorkflowDraftVersion = {
  id: string;
  draft_id: string;
  parent_version_id: string | null;
  title: string;
  name: string;
  description: string | null;
  icon_name: string | null;
  definition: WorkflowDefinition | null;
  node_count: number;
  created_by: string;
  created_at: string;
};

export type FastApiWorkflowDraftDetail = FastApiWorkflowDraftSummary & {
  versions: FastApiWorkflowDraftVersion[];
  runs_url?: string | null;
  has_webhook_token?: boolean;
  webhook_url?: string | null;
  webhook_token_redacted?: string | null;
};

export type FastApiRunSummary = {
  id: string;
  workflow_id: string;
  workflow_name?: string | null;
  /** Position in the workflow's run history, oldest = 1. */
  run_number?: number | null;
  version_number: number;
  source_draft_id?: string | null;
  source_draft_version_id?: string | null;
  status: WorkflowRunStatus;
  trigger_type: WorkflowTriggerType;
  input: Record<string, unknown> | null;
  node_count: number;
  succeeded_count: number;
  failed_count: number;
  duration_ms: number | null;
  total_tokens: number | null;
  total_cost: number | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
};

export type FastApiRunStep = {
  id: string;
  node_id: string;
  node_type: string;
  agent_id?: string | null;
  agent_name?: string | null;
  status: WorkflowRunStatus;
  input_data: string | null;
  output_data: string | null;
  /** Model that answered this step; absent on older backends and on non-agent nodes. */
  model?: string | null;
  routed_to?: string[] | null;
  /** 0-based loop iteration this execution belongs to; null outside loop bodies. */
  loop_index?: number | null;
  /** 1-based retry counter, mutated in place by the engine (display-only). */
  attempt?: number;
  /** Raw engine error dict (type/message/source_node_id/…) — never a plain string. */
  error: Record<string, unknown> | null;
  token_usage: { prompt_tokens: number; completion_tokens: number } | null;
  cost: number | null;
  drift_score: number | null;
  drift_fsm_state: string | null;
  started_at: string | null;
  completed_at: string | null;
  duration_ms: number | null;
};

export type FastApiRunEvent = {
  id: string;
  kind: string;
  actor_id: string | null;
  actor_name: string | null;
  node_id: string | null;
  meta?: Record<string, unknown> | null;
  created_at: string;
};

export type RunStepActionStatus = "succeeded" | "failed" | "no_output";

export type FastApiRunStepAction = {
  id: string;
  /** Null = execution discarded by rerun. */
  step_id: string | null;
  node_id: string;
  sequence: number;
  tool_name: string;
  call_id?: string | null;
  status: RunStepActionStatus;
  arguments?: string | null;
  output?: string | null;
  error?: string | null;
  arguments_truncated?: boolean;
  output_truncated?: boolean;
  created_at: string;
};

export type FastApiRunDetail = {
  id: string;
  workflow_id: string;
  workflow_name: string;
  /** Position in the workflow's run history, oldest = 1. */
  run_number?: number | null;
  version_id: string;
  version_number: number;
  source_draft_id?: string | null;
  source_draft_version_id?: string | null;
  status: WorkflowRunStatus;
  trigger_type: WorkflowTriggerType;
  input: Record<string, unknown> | null;
  output: string | null;
  /** Raw engine error dict (type/message/source_node_id/…) — never a plain string. */
  error: Record<string, unknown> | null;
  duration_ms: number | null;
  total_tokens: number | null;
  total_cost: number | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  retried_from_run_id?: string | null;
  steps: FastApiRunStep[];
  events?: FastApiRunEvent[];
  actions?: FastApiRunStepAction[];
};

export type FastApiRunResponse = {
  id: string;
  workflow_id: string;
  version_id: string;
  version_number: number;
  status: WorkflowRunStatus;
  input: Record<string, unknown> | null;
  created_by: string;
  created_by_name: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
};

/** One enabled connector action resolved to registry name/description (parallel to tool_ids). */
export type FastApiToolAgentAction = {
  id: string;
  name: string;
  description: string;
  /** Connections-page provider key backing this action; null = credential-less. */
  connection_key?: string | null;
};

/** Seeded workflow tool agent (`GET /agents/tool-agents`) — the palette's Integrations feed. */
export type FastApiToolAgent = {
  id: string;
  name: string;
  slug: string;
  built_in: boolean;
  icon_name: string | null;
  description: string;
  system_prompt?: string;
  tool_ids: string[];
  providers: string[];
  actions: FastApiToolAgentAction[];
  /** Whether the org holds every connection this agent's providers need. */
  connected?: boolean;
};

// ─────────────────────────────────────────────────────────────────────────────
// Domain shapes (camelCase, timestamps as epoch ms)
// ─────────────────────────────────────────────────────────────────────────────

export type WorkflowSummary = {
  id: string;
  name: string;
  description: string | null;
  iconName: string | null;
  visibility: WorkflowVisibility;
  teamIds: string[];
  nodeCount: number;
  /** Kinds that can start this workflow (`webhook`, `cron`, ...). Empty = manual only. */
  triggerKinds: string[];
  connectorProviders: string[];
  /** Non-tool agents bound by the active version (tool agents show as connectors). */
  agentNames: string[];
  /** Topology for the card's graph thumbnail; null when there is nothing to draw. */
  graphShape: WorkflowGraphShape | null;
  /** Schedule facts, so a cron trigger can show its real cadence. */
  cronExpression: string | null;
  cronTimezone: string | null;
  runCount: number;
  lastRunAt: number | null;
  activeVersionId: string | null;
  activeVersionNumber: number | null;
  createdBy: string;
  createdByName: string | null;
  createdAt: number;
  updatedAt: number;
  canWrite: boolean;
  /** Draft this workflow was published from, when it still exists (owner's Edit jumps here). */
  sourceDraftId: string | null;
  pinned: boolean;
  orgName: string | null;
  delistListingId: string | null;
  listingSourceId: string | null;
};

export type WorkflowVersionDetail = {
  id: string;
  versionNumber: number;
  definition: WorkflowDefinition;
  createdBy: string;
  createdByName: string | null;
  createdAt: number;
};

export type WorkflowDetail = WorkflowSummary & {
  activeVersion: WorkflowVersionDetail | null;
  hasWebhookToken: boolean;
  /** Stable public webhook endpoint (secret shown once separately on mint/rotate). */
  webhookUrl: string | null;
  /** Backend-redacted display string for the active secret (e.g. "•••• ab12"). */
  webhookTokenRedacted: string | null;
  /** Authenticated invoke URL for curl / A2A (`POST …/runs`). */
  runsUrl: string | null;
};

export type PublishedWorkflow = WorkflowSummary & {
  hasWebhookToken: boolean;
  webhookUrl: string | null;
  /** One-time plaintext token when publishing minted one — never shown again. */
  webhookToken: string | null;
  webhookTokenRedacted: string | null;
  /** Authenticated invoke URL for curl / A2A. */
  runsUrl: string | null;
};

export type WebhookTokenRotation = {
  webhookToken: string;
  webhookUrl: string;
  createdAt: number;
};

export type WorkflowDraftSummary = {
  id: string;
  orgId: string;
  createdBy: string;
  createdByName: string | null;
  name: string;
  iconName: string | null;
  nodeCount: number;
  /** Library-card facts, populated on the draft LIST endpoint only. */
  triggerKinds: string[];
  cronExpression: string | null;
  cronTimezone: string | null;
  connectorProviders: string[];
  agentNames: string[];
  visibility: WorkflowVisibility;
  teamIds: string[];
  headVersionId: string | null;
  nextVersionNumber: number;
  createdAt: number;
  updatedAt: number;
};

export type WorkflowDraftVersionSummary = {
  id: string;
  draftId: string;
  parentVersionId: string | null;
  title: string;
  name: string;
  description: string | null;
  iconName: string | null;
  definition: WorkflowDefinition | null;
  nodeCount: number;
  createdBy: string;
  createdAt: number;
};

export type WorkflowDraftDetail = WorkflowDraftSummary & {
  /** The version chain, newest-first (sorted client-side by createdAt). */
  versions: WorkflowDraftVersionSummary[];
  /** Authenticated draft-run invoke URL (callable before publish). */
  runsUrl: string | null;
  /** True when a webhook secret has been minted on this draft (plaintext never returned here). */
  hasWebhookToken: boolean;
  /** Shared public webhook execute URL when a draft secret exists. */
  webhookUrl: string | null;
  webhookTokenRedacted: string | null;
};

export type RunSummary = {
  id: string;
  workflowId: string;
  workflowName?: string | null;
  /** 1-based position in the workflow's run history - how a run is NAMED
   *  ("Run 12"); 0 when an older backend omits it. */
  runNumber: number;
  versionNumber: number;
  sourceDraftId: string | null;
  sourceDraftVersionId: string | null;
  status: WorkflowRunStatus;
  triggerType: WorkflowTriggerType;
  input: Record<string, unknown> | null;
  nodeCount: number;
  succeededCount: number;
  failedCount: number;
  durationMs: number | null;
  totalTokens: number | null;
  totalCost: number | null;
  createdBy: string;
  createdByName: string | null;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
};

export type RunStepDetail = {
  id: string;
  nodeId: string;
  nodeType: string;
  agentId: string | null;
  agentName: string | null;
  status: WorkflowRunStatus;
  inputData: string | null;
  outputData: string | null;
  /** Model that answered this step; null on non-agent nodes and older backends. */
  model: string | null;
  routedTo: string[] | null;
  /** 0-based loop iteration this execution belongs to; null outside loop bodies.
   *  Executions are keyed (runId, nodeId, loopIndex) - one node yields N of them via loops. */
  loopIndex: number | null;
  /** 1-based retry counter. Display-only ("attempt 3/3"), never history - the engine
   *  mutates the step row in place on retry instead of appending a new one. */
  attempt: number;
  error: string | null;
  tokenUsage: { promptTokens: number; completionTokens: number } | null;
  cost: number | null;
  driftScore: number | null;
  driftFsmState: string | null;
  startedAt: number | null;
  completedAt: number | null;
  durationMs: number | null;
};

export type RunEvent = {
  id: string;
  kind: string;
  actorId: string | null;
  actorName: string | null;
  nodeId: string | null;
  meta: Record<string, unknown>;
  createdAt: number;
};

export type RunStepAction = {
  id: string;
  /** Null = execution discarded by rerun. */
  stepId: string | null;
  nodeId: string;
  sequence: number;
  toolName: string;
  callId: string | null;
  status: RunStepActionStatus;
  arguments: string | null;
  output: string | null;
  error: string | null;
  argumentsTruncated: boolean;
  outputTruncated: boolean;
  createdAt: number;
};

export type RunDetail = {
  id: string;
  workflowId: string;
  workflowName: string;
  /** 1-based position in the workflow's run history - how a run is NAMED
   *  ("Run 12"); 0 when an older backend omits it. */
  runNumber: number;
  versionId: string;
  versionNumber: number;
  sourceDraftId: string | null;
  sourceDraftVersionId: string | null;
  status: WorkflowRunStatus;
  triggerType: WorkflowTriggerType;
  input: Record<string, unknown> | null;
  output: string | null;
  error: string | null;
  /** Structured view of the engine's error dict; `error` above stays the flat display string. */
  runError: WorkflowRunError | null;
  durationMs: number | null;
  totalTokens: number | null;
  totalCost: number | null;
  createdBy: string;
  createdByName: string | null;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
  retriedFromRunId?: string | null;
  steps: RunStepDetail[];
  /** created_at asc from the backend; [] on older backends without events. */
  events: RunEvent[];
  /** Flat across every step of the run; [] on older backends without actions. */
  actions: RunStepAction[];
};

export type RunResponse = {
  id: string;
  workflowId: string;
  versionId: string;
  versionNumber: number;
  status: WorkflowRunStatus;
  input: Record<string, unknown> | null;
  createdBy: string;
  createdByName: string | null;
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
};

/** Human-readable resolution of one enabled connector action on a tool agent. */
export type ToolAgentAction = {
  id: string;
  name: string;
  description: string;
  /** Connections-page provider key backing this action (delegated providers map to their
   *  parent, e.g. outlook → microsoft); null = credential-less, no connection needed. */
  connectionKey: string | null;
};

/** System-seeded, workflow-only agent wrapping a set of connector tools (read-only). */
export type ToolAgent = {
  id: string;
  name: string;
  slug: string;
  builtIn: boolean;
  iconName: string | null;
  description: string;
  /** Operator system prompt from the seeded tool agent. */
  systemPrompt: string;
  toolIds: string[];
  providers: string[];
  actions: ToolAgentAction[];
  /** Whether the org holds every connection this agent's providers need
   *  (display hint only — the agent stays droppable either way). */
  connected: boolean;
};

// ─────────────────────────────────────────────────────────────────────────────
// Mappers
// ─────────────────────────────────────────────────────────────────────────────

function toTimestamp(value: string | null | undefined): number {
  const ts = value ? Date.parse(value) : NaN;
  return Number.isFinite(ts) ? ts : Date.now();
}

/** ISO 8601 -> epoch ms; null for absent or unparseable values. */
export function toTimestampOrNull(value: string | null | undefined): number | null {
  const ts = value ? Date.parse(value) : NaN;
  return Number.isFinite(ts) ? ts : null;
}

export function mapWorkflowSummary(w: FastApiWorkflowSummary): WorkflowSummary {
  return {
    id: w.id,
    name: w.name,
    description: w.description ?? null,
    iconName: w.icon_name ?? null,
    visibility: w.visibility,
    teamIds: w.team_ids ?? [],
    nodeCount: w.node_count ?? 0,
    triggerKinds: w.trigger_kinds ?? [],
    connectorProviders: w.connector_providers ?? [],
    agentNames: w.agent_names ?? [],
    graphShape: w.graph_shape ?? null,
    cronExpression: w.cron_expression ?? null,
    cronTimezone: w.cron_timezone ?? null,
    runCount: w.run_count ?? 0,
    lastRunAt: toTimestampOrNull(w.last_run_at),
    activeVersionId: w.active_version_id,
    activeVersionNumber: w.active_version_number ?? null,
    createdBy: w.created_by,
    createdByName: w.created_by_name ?? null,
    createdAt: toTimestamp(w.created_at),
    updatedAt: toTimestamp(w.updated_at),
    canWrite: w.can_write === true,
    sourceDraftId: w.source_draft_id ?? null,
    pinned: w.pinned === true,
    orgName: w.org_name ?? null,
    delistListingId: w.delist_listing_id ?? null,
    listingSourceId: w.listing_source_id ?? null,
  };
}

export function mapWorkflowVersion(v: FastApiWorkflowVersion): WorkflowVersionDetail {
  return {
    id: v.id,
    versionNumber: v.version_number,
    definition: v.definition ?? {},
    createdBy: v.created_by,
    createdByName: v.created_by_name ?? null,
    createdAt: toTimestamp(v.created_at),
  };
}

export function mapWorkflowDetail(w: FastApiWorkflowDetail): WorkflowDetail {
  return {
    ...mapWorkflowSummary(w),
    activeVersion: w.active_version ? mapWorkflowVersion(w.active_version) : null,
    hasWebhookToken: w.has_webhook_token === true,
    webhookUrl: w.webhook_url ?? null,
    webhookTokenRedacted: w.webhook_token_redacted ?? null,
    runsUrl: w.runs_url ?? null,
  };
}

export function mapPublishedWorkflow(w: FastApiPublishedWorkflow): PublishedWorkflow {
  return {
    ...mapWorkflowSummary(w),
    hasWebhookToken: w.has_webhook_token === true,
    webhookUrl: w.webhook_url ?? null,
    webhookToken: w.webhook_token ?? null,
    webhookTokenRedacted: w.webhook_token_redacted ?? null,
    runsUrl: w.runs_url ?? null,
  };
}

export function mapWebhookTokenRotation(r: FastApiWebhookTokenResponse): WebhookTokenRotation {
  return {
    webhookToken: r.webhook_token,
    webhookUrl: r.webhook_url,
    createdAt: toTimestamp(r.created_at),
  };
}

export function mapWorkflowDraftSummary(d: FastApiWorkflowDraftSummary): WorkflowDraftSummary {
  return {
    id: d.id,
    orgId: d.org_id,
    createdBy: d.created_by,
    createdByName: d.created_by_name ?? null,
    name: d.name,
    iconName: d.icon_name ?? null,
    nodeCount: d.node_count ?? 0,
    triggerKinds: d.trigger_kinds ?? [],
    cronExpression: d.cron_expression ?? null,
    cronTimezone: d.cron_timezone ?? null,
    connectorProviders: d.connector_providers ?? [],
    agentNames: d.agent_names ?? [],
    visibility: d.visibility,
    teamIds: d.team_ids ?? [],
    headVersionId: d.head_version_id,
    nextVersionNumber: d.next_version_number,
    createdAt: toTimestamp(d.created_at),
    updatedAt: toTimestamp(d.updated_at),
  };
}

export function mapWorkflowDraftVersion(v: FastApiWorkflowDraftVersion): WorkflowDraftVersionSummary {
  return {
    id: v.id,
    draftId: v.draft_id,
    parentVersionId: v.parent_version_id,
    title: v.title,
    name: v.name,
    description: v.description ?? null,
    iconName: v.icon_name ?? null,
    definition: v.definition ?? null,
    nodeCount: v.node_count ?? 0,
    createdBy: v.created_by,
    createdAt: toTimestamp(v.created_at),
  };
}

export function mapWorkflowDraftDetail(d: FastApiWorkflowDraftDetail): WorkflowDraftDetail {
  return {
    ...mapWorkflowDraftSummary(d),
    // Backend returns newest-first; sort client-side to keep the invariant explicit.
    versions: (d.versions ?? []).map(mapWorkflowDraftVersion).sort((a, b) => b.createdAt - a.createdAt),
    runsUrl: d.runs_url ?? null,
    hasWebhookToken: d.has_webhook_token === true,
    webhookUrl: d.webhook_url ?? null,
    webhookTokenRedacted: d.webhook_token_redacted ?? null,
  };
}

export function mapRunSummary(r: FastApiRunSummary): RunSummary {
  return {
    id: r.id,
    workflowId: r.workflow_id,
    workflowName: r.workflow_name ?? null,
    runNumber: r.run_number ?? 0,
    versionNumber: r.version_number,
    sourceDraftId: r.source_draft_id ?? null,
    sourceDraftVersionId: r.source_draft_version_id ?? null,
    status: r.status,
    triggerType: r.trigger_type,
    input: r.input ?? null,
    nodeCount: r.node_count ?? 0,
    succeededCount: r.succeeded_count ?? 0,
    failedCount: r.failed_count ?? 0,
    durationMs: r.duration_ms ?? null,
    totalTokens: r.total_tokens ?? null,
    totalCost: r.total_cost ?? null,
    createdBy: r.created_by,
    createdByName: r.created_by_name ?? null,
    createdAt: toTimestamp(r.created_at),
    startedAt: toTimestampOrNull(r.started_at),
    completedAt: toTimestampOrNull(r.completed_at),
  };
}

/** Pull a display message out of the engine's error dict — never render the dict itself. */
function errorMessage(error: Record<string, unknown> | null): string | null {
  if (!error) return null;
  if (typeof error.message === "string") return error.message;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

/** Structured run/step error - `{type, message, ...maybe node info}` JSONB from the engine. */
export type WorkflowRunError = {
  type: string | null;
  message: string;
  /** Node the failure originated from, when the engine recorded one ("Jump to failed node"). */
  sourceNodeId: string | null;
};

function asNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Parse the engine's error dict without flattening; null when there is no error. */
export function parseRunError(error: Record<string, unknown> | null | undefined): WorkflowRunError | null {
  if (!error) return null;
  return {
    type: asNonEmptyString(error.type),
    message: errorMessage(error) ?? "",
    sourceNodeId: asNonEmptyString(error.source_node_id),
  };
}

export function mapRunStep(s: FastApiRunStep): RunStepDetail {
  return {
    id: s.id,
    nodeId: s.node_id,
    nodeType: s.node_type,
    agentId: s.agent_id ?? null,
    agentName: s.agent_name ?? null,
    status: s.status,
    inputData: s.input_data ?? null,
    outputData: s.output_data ?? null,
    model: s.model ?? null,
    routedTo: s.routed_to ?? null,
    loopIndex: s.loop_index ?? null,
    attempt: s.attempt ?? 1,
    error: errorMessage(s.error),
    tokenUsage: s.token_usage
      ? {
          promptTokens: s.token_usage.prompt_tokens,
          completionTokens: s.token_usage.completion_tokens,
        }
      : null,
    cost: s.cost ?? null,
    driftScore: s.drift_score ?? null,
    driftFsmState: s.drift_fsm_state ?? null,
    startedAt: toTimestampOrNull(s.started_at),
    completedAt: toTimestampOrNull(s.completed_at),
    durationMs: s.duration_ms ?? null,
  };
}

export function mapRunEvent(e: FastApiRunEvent): RunEvent {
  return {
    id: e.id,
    kind: e.kind,
    actorId: e.actor_id ?? null,
    actorName: e.actor_name ?? null,
    nodeId: e.node_id ?? null,
    meta: e.meta ?? {},
    createdAt: toTimestamp(e.created_at),
  };
}

export function mapRunStepAction(a: FastApiRunStepAction): RunStepAction {
  return {
    id: a.id,
    stepId: a.step_id ?? null,
    nodeId: a.node_id,
    sequence: a.sequence,
    toolName: a.tool_name,
    callId: a.call_id ?? null,
    status: a.status,
    arguments: a.arguments ?? null,
    output: a.output ?? null,
    error: a.error ?? null,
    argumentsTruncated: a.arguments_truncated ?? false,
    outputTruncated: a.output_truncated ?? false,
    createdAt: toTimestamp(a.created_at),
  };
}

export function mapRunDetail(r: FastApiRunDetail): RunDetail {
  return {
    id: r.id,
    workflowId: r.workflow_id,
    workflowName: r.workflow_name,
    runNumber: r.run_number ?? 0,
    versionId: r.version_id,
    versionNumber: r.version_number,
    sourceDraftId: r.source_draft_id ?? null,
    sourceDraftVersionId: r.source_draft_version_id ?? null,
    status: r.status,
    triggerType: r.trigger_type,
    input: r.input ?? null,
    output: r.output ?? null,
    error: errorMessage(r.error),
    runError: parseRunError(r.error),
    durationMs: r.duration_ms ?? null,
    totalTokens: r.total_tokens ?? null,
    totalCost: r.total_cost ?? null,
    createdBy: r.created_by,
    createdByName: r.created_by_name ?? null,
    createdAt: toTimestamp(r.created_at),
    startedAt: toTimestampOrNull(r.started_at),
    completedAt: toTimestampOrNull(r.completed_at),
    retriedFromRunId: r.retried_from_run_id ?? null,
    steps: (r.steps ?? []).map(mapRunStep),
    events: (r.events ?? []).map(mapRunEvent),
    actions: (r.actions ?? []).map(mapRunStepAction),
  };
}

export function mapRunResponse(r: FastApiRunResponse): RunResponse {
  return {
    id: r.id,
    workflowId: r.workflow_id,
    versionId: r.version_id,
    versionNumber: r.version_number,
    status: r.status,
    input: r.input ?? null,
    createdBy: r.created_by,
    createdByName: r.created_by_name ?? null,
    createdAt: toTimestamp(r.created_at),
    startedAt: toTimestampOrNull(r.started_at),
    completedAt: toTimestampOrNull(r.completed_at),
  };
}

export function mapToolAgent(a: FastApiToolAgent): ToolAgent {
  return {
    id: a.id,
    name: a.name,
    slug: a.slug,
    builtIn: a.built_in,
    iconName: a.icon_name ?? null,
    description: a.description,
    systemPrompt: a.system_prompt ?? "",
    toolIds: a.tool_ids ?? [],
    providers: a.providers ?? [],
    actions: (a.actions ?? []).map((action) => ({
      id: action.id,
      name: action.name,
      description: action.description,
      connectionKey: action.connection_key ?? null,
    })),
    connected: a.connected ?? true,
  };
}

export function splitToolAgents(toolAgents: readonly ToolAgent[]): {
  orgToolAgents: ToolAgent[];
  systemToolAgents: ToolAgent[];
} {
  return {
    orgToolAgents: toolAgents.filter((toolAgent) => !toolAgent.builtIn),
    systemToolAgents: toolAgents.filter((toolAgent) => toolAgent.builtIn),
  };
}

export type RunStatusCounts = {
  succeeded: number;
  failed: number;
  running: number;
  waiting: number;
  cancelled: number;
  rejected: number;
  pending: number;
};

export type FastApiOrgRunStats = RunStatusCounts & {
  total: number;
  median_duration_ms: number | null;
};

export type OrgRunStats = RunStatusCounts & {
  total: number;
  medianDurationMs: number | null;
};

export type WorkflowRunRollup = RunStatusCounts & {
  workflowId: string;
  workflowName: string | null;
  workflowOpenable: boolean;
  total: number;
  lastRunAt: number | null;
  medianDurationMs: number | null;
};

function mapRunStatusCounts(c: RunStatusCounts): RunStatusCounts {
  return {
    succeeded: c.succeeded ?? 0,
    failed: c.failed ?? 0,
    running: c.running ?? 0,
    waiting: c.waiting ?? 0,
    cancelled: c.cancelled ?? 0,
    rejected: c.rejected ?? 0,
    pending: c.pending ?? 0,
  };
}

export function mapOrgRunStats(s: FastApiOrgRunStats): OrgRunStats {
  return {
    total: s.total ?? 0,
    ...mapRunStatusCounts(s),
    medianDurationMs: s.median_duration_ms ?? null,
  };
}

type FastApiRunSeriesBucket = RunStatusCounts & {
  start: string;
  total: number;
};

export type FastApiRunSeries = {
  bucket_seconds: number;
  items: FastApiRunSeriesBucket[];
};

export type RunSeriesBucket = RunStatusCounts & {
  start: number;
  total: number;
};

export type RunSeries = {
  bucketMs: number;
  items: RunSeriesBucket[];
};

export function mapRunSeries(s: FastApiRunSeries): RunSeries {
  return {
    bucketMs: (s.bucket_seconds ?? 0) * 1000,
    items: (s.items ?? []).map((b) => ({
      start: toTimestamp(b.start),
      total: b.total ?? 0,
      ...mapRunStatusCounts(b),
    })),
  };
}

export type WorkflowIssue = {
  code: string;
  severity: "error" | "warning";
  message: string;
  nodeId: string | null;
  params: Record<string, string | number>;
};

export function mapWorkflowIssues(raw: unknown): WorkflowIssue[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): WorkflowIssue[] => {
    if (typeof item !== "object" || item === null) return [];
    const r = item as Record<string, unknown>;
    if (typeof r.code !== "string" || typeof r.message !== "string") return [];
    const params: Record<string, string | number> = {};
    if (typeof r.params === "object" && r.params !== null) {
      for (const [key, value] of Object.entries(r.params)) {
        if (typeof value === "string" || typeof value === "number") params[key] = value;
      }
    }
    return [
      {
        code: r.code,
        severity: r.severity === "warning" ? "warning" : "error",
        message: r.message,
        nodeId: typeof r.node_id === "string" ? r.node_id : null,
        params,
      },
    ];
  });
}
