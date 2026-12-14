/**
 * Shared model types for the workflow canvas — the client-side graph the canvas
 * edits (`CanvasGraph`) and the node/edge shapes it is built from. Kept free of
 * React/server imports so `canvas-serialize.ts` (and its vitest suite) can stay
 * pure. The backend definition schema lives in `ai/internals/workflows.md`; the
 * mapping between the two is `app/components/workflow/canvas-serialize.ts`.
 */

import type { LucideIcon } from "lucide-react";
import { tr } from "~/lib/tr";

export type TriggerScheduleRepeat = "weekly" | "monthly";

/** Kinds the empty-trigger picker offers (API is legacy-only — same ingress story as webhook).
 *  `manual` is declarative: a person starts the run from Run mode / the invoke URL. */
export type TriggerPickerKind = "schedule" | "webhook" | "file_upload" | "event" | "manual";

/** All persisted trigger kinds, including legacy `api` from older drafts. */
export type TriggerAddKind = TriggerPickerKind | "api";

/** One schedule/webhook/event (etc.) entry on a single trigger canvas node. */
export type TriggerDefinition = {
  id: string;
  title?: string;
  subtitle?: string;
  scheduleTimeLocal?: string;
  scheduleRepeat?: TriggerScheduleRepeat;
  scheduleWeekdays?: number[];
  scheduleDayOfMonth?: number;
  scheduleTimezone?: string;
  apiEndpoint?: string;
  /** Provider slug for `trigger_type: "event"` (e.g. `github`). */
  eventProvider?: string;
  /** Provider event name (e.g. `issue_opened`). */
  eventName?: string;
  /** Optional GitHub `repo.full_name` filter (`owner/repo`). */
  eventRepoFilter?: string;
  triggerAddKind?: TriggerAddKind;
  /**
   * Raw cron expression loaded from a saved definition when it cannot be
   * expressed with the schedule fields above (e.g. step exprs like "0-30/15").
   * Serialization re-emits it unchanged unless the user configured schedule fields.
   */
  cronExpression?: string;
};

/** Defaults applied when the user picks a trigger kind in the picker. */
export function defaultsForTriggerKind(kind: TriggerAddKind): Partial<TriggerDefinition> {
  if (kind === "schedule") return { triggerAddKind: kind, scheduleTimeLocal: "09:00" };
  if (kind === "event") {
    return { triggerAddKind: kind, eventProvider: "github", eventName: "issue_opened" };
  }
  return { triggerAddKind: kind };
}

export type TriggerDefinitionPatch = Partial<Omit<TriggerDefinition, "id">>;

/**
 * Fan-out failure policy — a node with >1 outgoing edges runs all targets
 * concurrently; `on_failure` on that node governs what happens when a branch
 * fails. Default `fail_fast` when omitted (matches backend).
 */
export type FanOutOnFailure = "fail_fast" | "continue";

/**
 * Join merge policy — a node with >1 incoming edges barriers until every
 * upstream path arrives, then merges inputs per `merge_strategy` on that node.
 * Default `concatenate` when omitted (matches backend).
 */
export type JoinMergeStrategy = "concatenate" | "json_object" | "first_completed";

/** One canvas node; `definitions` holds every trigger configured on that node. */
export type CanvasTrigger = {
  id: string;
  x: number;
  y: number;
  configured?: boolean;
  /** Node-level label on the node / inspector header. */
  title?: string;
  subtitle?: string;
  definitions: TriggerDefinition[];
  /** Fan-out failure policy — serialized as `on_failure` when the node has >1 outgoing edges. */
  onFailure?: FanOutOnFailure;
};

export type CanvasTriggerNodePatch = Partial<
  Pick<CanvasTrigger, "title" | "subtitle" | "configured" | "definitions" | "onFailure">
>;

export type CanvasAgent = {
  id: string;
  x: number;
  y: number;
  assigned?: boolean;
  /** Backend agent id (`agents.server.ts` `AgentLibraryDoc._id`) — serialized as the node's `agent_id`. */
  agentId?: string;
  /** Display label of the linked library agent (resolved from the agent library, not persisted). */
  libraryName?: string;
  /** Schedule/API definitions owned by this agent (no separate canvas trigger node). */
  definitions?: TriggerDefinition[];
  /** Node-level system prompt override — serialized as `prompt_override` (empty ⇒ key omitted). */
  promptOverride?: string;
  /**
   * User-message template for this node — serialized as `input` (empty ⇒ key omitted).
   * Supports `{{upstream}}`, `{{run_input}}`, `{{node.<id>.output}}`. Empty = use upstream payload.
   */
  input?: string;
  /** Node-level output shaping instructions — serialized as `output_format` (empty ⇒ key omitted). */
  outputFormat?: string;
  /** Tool ids switched off for this node — serialized as `disabled_tool_ids` (empty ⇒ key omitted).
   * @deprecated Use enabledToolIds instead. Kept for backward compat with saved definitions. */
  disabledToolIds?: string[];
  /** Tool ids explicitly enabled for this node — serialized as `enabled_tool_ids`. */
  enabledToolIds?: string[];
  variables?: string[];
  requiredInfo?: string[];
  /** Join merge policy — serialized as `merge_strategy` when the node has >1 incoming edges. */
  mergeStrategy?: JoinMergeStrategy;
  /** Fan-out failure policy — serialized as `on_failure` when the node has >1 outgoing edges. */
  onFailure?: FanOutOnFailure;
  condition?: boolean;
};

/** Checkpoint canvas node — serialized as a `checkpoint` node. */
export type CanvasHuman = {
  id: string;
  x: number;
  y: number;
  /** Instruction shown to the approver (the node's `prompt`). */
  prompt?: string;
  /** Join merge policy — serialized as `merge_strategy` when the node has >1 incoming edges. */
  mergeStrategy?: JoinMergeStrategy;
  /** Fan-out failure policy — serialized as `on_failure` when the node has >1 outgoing edges. */
  onFailure?: FanOutOnFailure;
};

export type FileUploadSource =
  | { kind: "dataroom"; documentId: string; location: string }
  | { kind: "cloud"; connectionId: string; fileId: string; location: string };

export type FileDownloadDestination =
  | { kind: "dataroom"; folderId: string | null; location: string }
  | { kind: "cloud"; connectionId: string; folderId: string | null; location: string };

export function fileUploadPresetLocation(node: Pick<CanvasFileUpload, "download" | "source" | "destination">): string | null {
  return (node.download ? node.destination?.location : node.source?.location) ?? null;
}

export function fileNodeTitle(node: Pick<CanvasFileUpload, "download" | "preset">): string {
  if (node.download) {
    return node.preset
      ? tr("workflow.palette.fileDownloadPreset", "Download to destination")
      : tr("workflow.fileDownload", "Download file");
  }
  return node.preset
    ? tr("workflow.palette.fileUploadPreset", "Upload from source")
    : tr("workflow.uploadFile", "Upload file");
}

/** File-upload canvas node — serialized as a `file_upload` node. */
export type CanvasFileUpload = {
  id: string;
  x: number;
  y: number;
  /** Instruction shown to the uploader (the node's `prompt`). */
  prompt?: string;
  download?: boolean;
  preset?: boolean;
  source?: FileUploadSource;
  destination?: FileDownloadDestination;
  /** Join merge policy — serialized as `merge_strategy` when the node has >1 incoming edges. */
  mergeStrategy?: JoinMergeStrategy;
  /** Fan-out failure policy — serialized as `on_failure` when the node has >1 outgoing edges. */
  onFailure?: FanOutOnFailure;
};

export type CanvasNodeKind = "trigger" | "agent" | "human" | "file_upload";

export type PortSide = "left" | "right" | "top" | "bottom";

export type WorkflowEdge = {
  id: string;
  fromKind: CanvasNodeKind;
  fromId: string;
  toKind: CanvasNodeKind;
  toId: string;
  /** Output port used when the link was created (right/bottom). Omitted on older graphs. */
  fromSide?: PortSide;
  /** Input port used when the link was created (left/top). Omitted on older graphs. */
  toSide?: PortSide;
  label?: string;
};

/** The full editable graph state owned by `<WorkflowCanvas />`. */
export type CanvasGraph = {
  triggers: CanvasTrigger[];
  agents: CanvasAgent[];
  /** Checkpoint nodes (optional so pre-existing graph literals stay valid; absent ⇒ none). */
  humans?: CanvasHuman[];
  /** File-upload nodes (optional so pre-existing graph literals stay valid; absent ⇒ none). */
  fileUploads?: CanvasFileUpload[];
  edges: WorkflowEdge[];
};

/**
 * A picker option for the inspector panels: an `AgentPickerOption` resolved
 * with its icon and copy.
 *
 * @internal A type, not a component, so it has no page of its own.
 */
export type WorkflowLibraryAgentOption = {
  id?: string;
  label: string;
  description: string;
  detail: string;
  Icon: LucideIcon;
  /** Brand provider slug — when set, picker/nodes render `ProviderIcon` instead of Lucide. */
  providerIconSlug?: string;
  /** Agent icon hex color (agent-setting icon picker) — inline-styled over the default stroke class. */
  iconColor?: string;
  model?: string;
  systemPrompt?: string;
} & Pick<AgentPickerOption, "sourceDraftId" | "publishedAt" | "ownedByUser" | "versionTitle" | "card">;

/** Agent-library option fed into the canvas agent picker (loader-provided). */
export type AgentPickerOption = {
  id: string;
  label: string;
  description?: string;
  /** Chat model id from the library agent (e.g. `gpt-4o-mini`) — shown on canvas nodes. */
  model?: string;
  /** Agent system prompt — used as inspector placeholder / template prefill. */
  systemPrompt?: string;
  /** Lucide icon name from the library agent — rendered like the agent-setting identity icon. */
  icon?: string;
  /** Agent icon hex color from the library agent (agent-setting icon picker). */
  color?: string;
  /** Draft this copy was published from - republishes share it, so it groups versions of one agent. */
  sourceDraftId?: string;
  /** Publish time (epoch ms) - the newest copy in a `sourceDraftId` group is the latest version. */
  publishedAt?: number;
  /** The viewer may delete this copy (Agent Library's own rule); the palette offers Delete only then. */
  ownedByUser?: boolean;
  /**
   * Title of the draft version this copy was published from ("v3" unless someone renamed it), so the
   * palette and canvas number copies the way the draft does, gaps included. Absent when the draft
   * cannot be read (another person's agent) or the API does not say which version it came from.
   */
  versionTitle?: string;
  /** What the Agent Library's card shows, for the palette's hover card. Absent when the library has no copy. */
  card?: AgentCardFacts;
};

/** The Agent Library card's facts for one published copy (see `AgentCard`). */
export type AgentCardFacts = {
  iconName?: string;
  color?: string;
  blurb: string;
  tags: string[];
  connectorProviders: string[];
  showToolMark: boolean;
  publishedByName: string | null;
  usage: number | null;
};

/** World size in CSS pixels — large empty plane for panning. */
export const CANVAS_WORLD_PX = 40_000;

/** Stable "Agent_1", "Agent_2", … labels by graph position — the same identity
 *  shown on the node kind-label, execution trace, and rerun-candidate list. */
export function agentNumberMap(agents: { id: string; condition?: boolean }[]): Record<string, string> {
  const map: Record<string, string> = {};
  let agentCount = 0;
  let conditionCount = 0;
  for (const a of agents) {
    map[a.id] = a.condition ? `Condition_${++conditionCount}` : `Agent_${++agentCount}`;
  }
  return map;
}

/**
 * Whether this agent node must carry its own Input.
 *
 * Only an upstream **agent** hands down text that can stand in for a task, so
 * only that makes Input optional (empty then means “use upstream output”).
 * Everything else upstream leaves the agent without a task of its own:
 *
 * - **Trigger / nothing yet** — Draft Run sends `{}` as the trigger payload, so
 *   an empty Input makes the user turn the literal `"{}"`.
 * - **Checkpoint** — an approved checkpoint emits a decision envelope
 *   (`{"decision": "approved", "comment": …, "decided_by": …, "upstream_input": …}`,
 *   see `_run_checkpoint_node` / the step-decision endpoint), not prose. Passing
 *   that raw JSON as the agent's whole user turn is never the intent.
 * - **File upload** — the node emits the JSON-encoded file text, which is
 *   material to work on, not an instruction about what to do with it.
 *
 * The inspector labels the field from this, and `agentsMissingDraftRunInput`
 * gates the run on it, so the promise the panel makes and the check the run
 * enforces stay the same rule.
 */
export function agentInputRequired(edges: WorkflowEdge[], agentId: string): boolean {
  return !edges.some(
    (e) => e.toKind === "agent" && e.toId === agentId && e.fromKind === "agent",
  );
}

/** Linked agents that require Input (see `agentInputRequired`) and do not have it yet. */
export function agentsMissingDraftRunInput(graph: CanvasGraph): CanvasAgent[] {
  const edges = graph.edges ?? [];
  return (graph.agents ?? []).filter((a) => {
    if (a.condition || !(a.assigned === true && (a.libraryName?.trim()?.length ?? 0) > 0)) return false;
    if (a.input?.trim()) return false;
    return agentInputRequired(edges, a.id);
  });
}
