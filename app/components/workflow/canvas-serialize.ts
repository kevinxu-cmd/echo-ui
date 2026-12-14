/**
 * Pure graph ⇄ definition mapping for the workflow canvas.
 *
 * `serializeGraph` emits the backend definition shape from `ai/internals/workflows.md`
 * (`{ nodes: [...] }`); `deserializeDefinition` rebuilds a `CanvasGraph` from it.
 * Layout is persisted in the root extension key `"_layout"` — the backend
 * validator only reads `"nodes"` and ignores unknown root keys.
 *
 * ## Fan-out / join are edge semantics (no gate nodes)
 * A node with >1 outgoing edges fans out (all targets run concurrently;
 * `on_failure` on that node tunes failure handling). A node with >1 incoming
 * edges is a join (`merge_strategy` on that node tunes the merge). The legacy
 * `parallel_gate`/`sync_gate` node types now fail backend validation, so
 * deserialize collapses them: a gate's incoming edges are redirected to its
 * targets, a sync gate's `merge_strategy` moves onto the join target, and a
 * parallel gate's `on_failure` moves onto the fanning source.
 *
 * ## Passthrough (lossless round-trips for what the canvas cannot draw)
 * The canvas only draws `trigger`, `agent`, and `checkpoint` nodes with
 * plain edges. Everything else in a saved definition is captured into a
 * `DefinitionPassthrough` on deserialize and re-emitted unchanged on
 * serialize, so editing a draft that contains advanced material does not
 * destroy it:
 *
 * - **Unknown node types** (`loop`, `sub_workflow`, …) are skipped
 *   on the canvas but re-emitted verbatim.
 * - **Node attrs** the canvas cannot edit (`timeout_seconds`,
 *   `on_error_edge`, …) are kept per drawable node and spread back onto the
 *   serialized node. Exception: `extra_tool_ids` (removed from the backend
 *   schema, 422s on save) is actively stripped instead of passed through.
 * - **Hidden edges** from a drawable node to a non-drawable node are re-emitted
 *   on that node (they cannot be drawn, so they also cannot be deleted here).
 * - **Edge attrs** (`output_format`, …) on drawable→drawable edges
 *   are re-attached keyed by `from->to`; deleting the edge on the canvas drops
 *   its attrs with it.
 * - **Root extras** (any key besides `nodes`/`_layout`) are re-emitted, as are
 *   `_layout` entries for non-drawable nodes.
 *
 * The `name` given to a save lives on the draft *version*, not inside the
 * definition, so `serializeGraph` accepts it for signature symmetry but does
 * not emit it.
 */


import type {
  CanvasAgent,
  CanvasFileUpload,
  FileDownloadDestination,
  FileUploadSource,
  CanvasGraph,
  CanvasHuman,
  CanvasTrigger,
  FanOutOnFailure,
  JoinMergeStrategy,
  TriggerDefinition,
  WorkflowEdge,
} from "~/components/workflow/canvas-model";
import { CANVAS_WORLD_PX } from "~/components/workflow/canvas-model";
import type { WorkflowDefinition } from "~/lib/workflows.mappers";
import { tr } from "~/lib/tr";

export type NodePosition = { x: number; y: number };

export type DefinitionPassthrough = {
  /** Non-drawable node objects, re-emitted verbatim (after all drawable nodes). */
  nodes: unknown[];
  /** Edges from a drawable node to a non-drawable node, keyed by source node id (verbatim). */
  hiddenEdgesBySource: Record<string, unknown[]>;
  /** Extra edge fields (output_format/…) keyed by `${fromId}->${toId}`. */
  edgeAttrs: Record<string, Record<string, unknown>>;
  /** Extra node fields the canvas cannot edit, keyed by drawable node id. */
  nodeAttrs: Record<string, Record<string, unknown>>;
  /** `_layout` entries for non-drawable nodes. */
  layout: Record<string, NodePosition>;
  /** Root keys besides `nodes`/`_layout`. */
  rootExtras: Record<string, unknown>;
};

export type DeserializedDefinition = {
  graph: CanvasGraph;
  passthrough: DefinitionPassthrough;
};

export function createEmptyPassthrough(): DefinitionPassthrough {
  return {
    nodes: [],
    hiddenEdgesBySource: {},
    edgeAttrs: {},
    nodeAttrs: {},
    layout: {},
    rootExtras: {},
  };
}

export function edgeAttrsKey(fromId: string, toId: string): string {
  return `${fromId}->${toId}`;
}

/** Auto-layout origin — near the world center so freshly loaded nodes are on-screen. */
export const AUTO_LAYOUT_ORIGIN: NodePosition = {
  x: CANVAS_WORLD_PX / 2 - 480,
  y: CANVAS_WORLD_PX / 2 - 360,
};
export const AUTO_LAYOUT_X_STEP = 250; // node w (220) + gap
export const AUTO_LAYOUT_Y_STEP = 130; // node h (~100) + gap + a little air
export const AUTO_LAYOUT_X_PAD = 80;
export const AUTO_LAYOUT_Y_PAD = 120;

/**
 * Node id of the trigger a brand-new draft opens with. Deliberately a stable
 * string rather than `crypto.randomUUID()`: the editor seeds this graph inside
 * a `useState` initializer, which runs once on the server for the SSR pass and
 * again on the client during hydration — a random id would differ between the
 * two. The backend only requires node ids to be non-empty strings.
 */
export const NEW_DRAFT_TRIGGER_NODE_ID = "trigger-1";

/**
 * The canvas a brand-new draft (`/workflow/new`) opens on: one unconfigured
 * trigger node at the auto-layout origin.
 *
 * Every publishable definition has exactly one trigger node (`validate_definition`
 * rule 1), so a blank plane only hides the step the workflow cannot go without.
 * The kind is left unset on purpose — picking one here would silently decide how
 * the workflow starts; unset renders the same kind picker in the inspector that a
 * palette-dropped trigger gets, and keeps the publish/preflight gates honest.
 */
export function newDraftCanvasGraph(): CanvasGraph {
  return {
    triggers: [
      {
        id: NEW_DRAFT_TRIGGER_NODE_ID,
        x: AUTO_LAYOUT_ORIGIN.x,
        y: AUTO_LAYOUT_ORIGIN.y,
        configured: false,
        definitions: [{ id: `${NEW_DRAFT_TRIGGER_NODE_ID}-def-0` }],
      },
    ],
    agents: [],
    humans: [],
    fileUploads: [],
    edges: [],
  };
}

const DEFAULT_CRON_EXPRESSION = "0 9 * * *";

// ─────────────────────────────────────────────────────────────────────────────
// Cron ⇄ schedule fields (best-effort standard 5-field cron)
// ─────────────────────────────────────────────────────────────────────────────

function parseTimeLocal(value: string | undefined): { hour: number; minute: number } {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value?.trim() ?? "");
  if (!match) return { hour: 9, minute: 0 };
  return { hour: parseInt(match[1], 10), minute: parseInt(match[2], 10) };
}

function hasScheduleFields(d: TriggerDefinition): boolean {
  return (
    (d.scheduleTimeLocal?.trim() ?? "").length > 0 ||
    (d.scheduleWeekdays?.length ?? 0) > 0 ||
    d.scheduleDayOfMonth != null ||
    d.scheduleRepeat != null
  );
}

/** `{minute} {hour} {dom} * {dow}` from the schedule fields (defaults: 09:00, weekly, every day). */
export function deriveCronExpression(d: TriggerDefinition): string {
  const { hour, minute } = parseTimeLocal(d.scheduleTimeLocal);
  const repeat = d.scheduleRepeat ?? "weekly";
  if (repeat === "monthly") {
    const dom = Math.min(31, Math.max(1, d.scheduleDayOfMonth ?? 1));
    return `${minute} ${hour} ${dom} * *`;
  }
  const weekdays = [...new Set(d.scheduleWeekdays ?? [])]
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    .sort((a, b) => a - b);
  const dow = weekdays.length > 0 ? weekdays.join(",") : "*";
  return `${minute} ${hour} * * ${dow}`;
}

/** Cron the trigger definition should persist: schedule fields win, then a loaded raw cron, then the default. */
function cronForDefinition(d: TriggerDefinition): string {
  if (hasScheduleFields(d)) return deriveCronExpression(d);
  return d.cronExpression?.trim() || DEFAULT_CRON_EXPRESSION;
}

/** Best-effort inverse of {@link deriveCronExpression}; null when the cron is not in that shape. */
export function parseCronExpression(
  expression: string,
): Pick<
  TriggerDefinition,
  "scheduleTimeLocal" | "scheduleRepeat" | "scheduleWeekdays" | "scheduleDayOfMonth"
> | null {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) return null;
  const [minuteRaw, hourRaw, domRaw, monthRaw, dowRaw] = parts;
  if (monthRaw !== "*") return null;
  if (!/^\d{1,2}$/.test(minuteRaw) || !/^\d{1,2}$/.test(hourRaw)) return null;
  const minute = parseInt(minuteRaw, 10);
  const hour = parseInt(hourRaw, 10);
  if (minute > 59 || hour > 23) return null;
  const scheduleTimeLocal = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  if (/^\d{1,2}$/.test(domRaw) && dowRaw === "*") {
    const dom = parseInt(domRaw, 10);
    if (dom < 1 || dom > 31) return null;
    return { scheduleTimeLocal, scheduleRepeat: "monthly", scheduleDayOfMonth: dom };
  }
  if (domRaw !== "*") return null;
  if (dowRaw === "*") return { scheduleTimeLocal, scheduleRepeat: "weekly" };
  if (!/^\d(,\d)*$/.test(dowRaw)) return null;
  const weekdays = [...new Set(dowRaw.split(",").map((n) => parseInt(n, 10)))].sort((a, b) => a - b);
  if (weekdays.some((n) => n > 6)) return null;
  return { scheduleTimeLocal, scheduleRepeat: "weekly", scheduleWeekdays: weekdays };
}

// ─────────────────────────────────────────────────────────────────────────────
// Serialize
// ─────────────────────────────────────────────────────────────────────────────

/** Every definition on a trigger node with a chosen, still-supported kind.
 *  Exported so the editor's publish gate tests the same thing the serializer
 *  emits as `trigger_types` — an empty list is what the backend rejects. */
export function configuredTriggerDefinitions(t: CanvasTrigger): TriggerDefinition[] {
  // "api" is a legacy kind the picker no longer offers (dropped from the
  // backend's allowed trigger types) — never re-emit it on save.
  return (t.definitions ?? []).filter((d) => d.triggerAddKind != null && d.triggerAddKind !== "api");
}

/** Canvas kind name → backend `trigger_types` entry. */
const TRIGGER_KIND_TO_BACKEND_TYPE: Record<string, string> = {
  schedule: "cron",
  webhook: "webhook",
  file_upload: "file_upload",
  event: "event",
  manual: "manual",
};

/** Backend `config` object for an event trigger (provider + event + optional filters). */
function eventConfigForDefinition(def: TriggerDefinition): Record<string, unknown> {
  const provider = def.eventProvider?.trim() || "github";
  const event = def.eventName?.trim() || "issue_opened";
  const repo = def.eventRepoFilter?.trim() ?? "";
  const filters = repo.length > 0 ? { "repo.full_name": repo } : undefined;
  return {
    provider,
    event,
    ...(filters != null ? { filters } : {}),
  };
}

export function serializeGraph(
  graph: CanvasGraph,
  options: { name?: string; passthrough?: DefinitionPassthrough } = {},
): WorkflowDefinition {
  const passthrough = options.passthrough ?? createEmptyPassthrough();

  const edgesBySource = new Map<string, WorkflowEdge[]>();
  const incomingCount = new Map<string, number>();
  for (const edge of graph.edges) {
    const list = edgesBySource.get(edge.fromId);
    if (list) list.push(edge);
    else edgesBySource.set(edge.fromId, [edge]);
    incomingCount.set(edge.toId, (incomingCount.get(edge.toId) ?? 0) + 1);
  }

  const buildEdges = (nodeId: string, labelled = false): unknown[] => {
    const out: unknown[] = [];
    for (const edge of edgesBySource.get(nodeId) ?? []) {
      out.push({
        ...(passthrough.edgeAttrs[edgeAttrsKey(edge.fromId, edge.toId)] ?? {}),
        to: edge.toId,
        ...(labelled ? { label: edge.label?.trim() ?? "" } : {}),
      });
    }
    for (const hidden of passthrough.hiddenEdgesBySource[nodeId] ?? []) {
      out.push(hidden);
    }
    return out;
  };

  /** `on_failure` only matters on a fanning node (>1 outgoing incl. hidden edges). */
  const onFailureFor = (node: { id: string; onFailure?: FanOutOnFailure }) => {
    const outCount =
      (edgesBySource.get(node.id)?.length ?? 0) +
      (passthrough.hiddenEdgesBySource[node.id]?.length ?? 0);
    return node.onFailure != null && outCount > 1 ? { on_failure: node.onFailure } : {};
  };

  /** `merge_strategy` only matters on a join node (>1 incoming edges). */
  const mergeStrategyFor = (node: { id: string; mergeStrategy?: JoinMergeStrategy }) => {
    return node.mergeStrategy != null && (incomingCount.get(node.id) ?? 0) > 1
      ? { merge_strategy: node.mergeStrategy }
      : {};
  };

  const nodes: unknown[] = [];
  const layout: Record<string, NodePosition> = {};

  for (const t of graph.triggers) {
    // A trigger node may hold more than one kind (e.g. Webhook + Schedule) —
    // any one of them independently starts a run of the same downstream graph.
    const configuredDefs = configuredTriggerDefinitions(t);
    const cronDef = configuredDefs.find((d) => d.triggerAddKind === "schedule");
    const eventDef = configuredDefs.find((d) => d.triggerAddKind === "event");
    nodes.push({
      ...(passthrough.nodeAttrs[t.id] ?? {}),
      id: t.id,
      type: "trigger",
      trigger_types: configuredDefs.map(
        (d) => TRIGGER_KIND_TO_BACKEND_TYPE[d.triggerAddKind!] ?? d.triggerAddKind,
      ),
      ...(cronDef ? { cron_expression: cronForDefinition(cronDef) } : {}),
      ...(cronDef?.scheduleTimezone?.trim() ? { timezone: cronDef.scheduleTimezone.trim() } : {}),
      ...(eventDef ? { config: eventConfigForDefinition(eventDef) } : {}),
      ...(t.title?.trim() ? { title: t.title.trim() } : {}),
      ...onFailureFor(t),
      edges: buildEdges(t.id),
    });
    layout[t.id] = { x: t.x, y: t.y };
  }

  for (const a of graph.agents) {
    if (a.condition) {
      const conditionInput = a.input?.trim() ?? "";
      nodes.push({
        ...(passthrough.nodeAttrs[a.id] ?? {}),
        id: a.id,
        type: "condition",
        agent_id: a.agentId ?? null,
        ...(conditionInput.length > 0 ? { input: conditionInput } : {}),
        ...mergeStrategyFor(a),
        ...onFailureFor(a),
        edges: buildEdges(a.id, true),
      });
      layout[a.id] = { x: a.x, y: a.y };
      continue;
    }
    const promptOverride = a.promptOverride?.trim() ?? "";
    const nodeInput = a.input?.trim() ?? "";
    const outputFormat = a.outputFormat?.trim() ?? "";
    const enabledToolIds = a.enabledToolIds ?? [];
    nodes.push({
      ...(passthrough.nodeAttrs[a.id] ?? {}),
      id: a.id,
      type: "agent",
      agent_id: a.agentId ?? null,
      ...(promptOverride.length > 0 ? { prompt_override: promptOverride } : {}),
      ...(nodeInput.length > 0 ? { input: nodeInput } : {}),
      ...(outputFormat.length > 0 ? { output_format: outputFormat } : {}),
      ...(enabledToolIds.length > 0 ? { enabled_tool_ids: enabledToolIds } : {}),
      ...(a.variables?.length ? { variables: a.variables } : {}),
      ...(a.requiredInfo?.length ? { required_info: a.requiredInfo } : {}),
      ...mergeStrategyFor(a),
      ...onFailureFor(a),
      edges: buildEdges(a.id),
    });
    layout[a.id] = { x: a.x, y: a.y };
  }

  for (const h of graph.humans ?? []) {
    const prompt = h.prompt?.trim() ?? "";
    nodes.push({
      ...(passthrough.nodeAttrs[h.id] ?? {}),
      id: h.id,
      type: "checkpoint",
      ...(prompt.length > 0 ? { prompt } : {}),
      ...mergeStrategyFor(h),
      ...onFailureFor(h),
      edges: buildEdges(h.id),
    });
    layout[h.id] = { x: h.x, y: h.y };
  }

  for (const fu of graph.fileUploads ?? []) {
    const prompt = fu.prompt?.trim() ?? "";
    nodes.push({
      ...(passthrough.nodeAttrs[fu.id] ?? {}),
      id: fu.id,
      type: fu.download ? "file_download" : "file_upload",
      ...(prompt.length > 0 ? { prompt } : {}),
      ...filePresetWire(fu),
      ...mergeStrategyFor(fu),
      ...onFailureFor(fu),
      edges: buildEdges(fu.id),
    });
    layout[fu.id] = { x: fu.x, y: fu.y };
  }

  for (const node of passthrough.nodes) nodes.push(node);
  for (const [id, pos] of Object.entries(passthrough.layout)) layout[id] = pos;

  return { ...passthrough.rootExtras, nodes, _layout: layout };
}

function filePresetWire(fu: CanvasFileUpload): Record<string, unknown> {
  const wire: Record<string, unknown> = fu.preset ? { preset: true } : {};
  if (fu.download && fu.destination) {
    const d = fu.destination;
    wire.destination =
      d.kind === "cloud"
        ? { kind: "cloud", connection_id: d.connectionId, folder_id: d.folderId, location: d.location }
        : { kind: "dataroom", folder_id: d.folderId, location: d.location };
  } else if (!fu.download && fu.source) {
    const src = fu.source;
    wire.source =
      src.kind === "cloud"
        ? { kind: "cloud", connection_id: src.connectionId, file_id: src.fileId, location: src.location }
        : { kind: "dataroom", document_id: src.documentId, location: src.location };
  }
  return wire;
}

function readFileUploadSource(value: unknown): FileUploadSource | undefined {
  if (!isRecord(value)) return undefined;
  const location = typeof value.location === "string" ? value.location : "";
  const documentId = nonEmptyString(value.document_id);
  if (value.kind === "dataroom" && documentId) return { kind: "dataroom", documentId, location };
  const connectionId = nonEmptyString(value.connection_id);
  const fileId = nonEmptyString(value.file_id);
  if (value.kind === "cloud" && connectionId && fileId) return { kind: "cloud", connectionId, fileId, location };
  return undefined;
}

function readFileDownloadDestination(value: unknown): FileDownloadDestination | undefined {
  if (!isRecord(value)) return undefined;
  const location = typeof value.location === "string" ? value.location : "";
  const folderId = nonEmptyString(value.folder_id) ?? null;
  if (value.kind === "dataroom") return { kind: "dataroom", folderId, location };
  const connectionId = nonEmptyString(value.connection_id);
  if (value.kind === "cloud" && connectionId) return { kind: "cloud", connectionId, folderId, location };
  return undefined;
}

// ─────────────────────────────────────────────────────────────────────────────
// Deserialize
// ─────────────────────────────────────────────────────────────────────────────

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

type DrawableKind = "trigger" | "agent" | "human" | "file_upload";

/** Wire node type → canvas kind for the node types the canvas can draw. */
function drawableKindForType(type: string | undefined): DrawableKind | null {
  if (type === "trigger" || type === "agent") return type;
  if (type === "condition") return "agent";
  if (type === "checkpoint") return "human";
  if (type === "file_upload" || type === "file_download") return "file_upload";
  return null;
}

/**
 * Fields owned by the canvas per drawable node type — everything else is
 * passthrough `nodeAttrs`. `extra_tool_ids` is listed as owned but never
 * re-emitted: legacy drafts may still carry it and the backend now rejects it,
 * so owning it here strips it on every round-trip.
 */
const OWNED_NODE_KEYS: Record<DrawableKind, ReadonlySet<string>> = {
  trigger: new Set(["id", "type", "trigger_type", "trigger_types", "cron_expression", "timezone", "config", "title", "on_failure", "edges"]),
  agent: new Set(["id", "type", "agent_id", "prompt_override", "input", "output_format", "extra_tool_ids", "disabled_tool_ids", "enabled_tool_ids", "variables", "required_info", "merge_strategy", "on_failure", "edges"]),
  human: new Set(["id", "type", "prompt", "merge_strategy", "on_failure", "edges"]),
  file_upload: new Set(["id", "type", "prompt", "preset", "source", "destination", "merge_strategy", "on_failure", "edges"]),
};

function readStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((t): t is string => typeof t === "string") : [];
}

function readFanOutOnFailure(value: unknown): FanOutOnFailure | undefined {
  return value === "fail_fast" || value === "continue" ? value : undefined;
}

function readJoinMergeStrategy(value: unknown): JoinMergeStrategy | undefined {
  return value === "concatenate" || value === "json_object" || value === "first_completed"
    ? value
    : undefined;
}

type LegacyGate = {
  targets: string[];
  mergeStrategy?: JoinMergeStrategy;
  onFailure?: FanOutOnFailure;
};

/**
 * Collapse legacy `parallel_gate`/`sync_gate` nodes — the backend now rejects
 * them ("unknown type"), so saved definitions that still contain gates are
 * rewritten into edge semantics on load: every edge into a gate is redirected
 * to the gate's (transitively resolved) non-gate targets, a sync gate's
 * `merge_strategy` moves onto each join target, and a parallel gate's
 * `on_failure` moves onto each fanning source. Attrs on redirected edges are
 * dropped (gate edges never carried conditions).
 */
function collapseLegacyGateNodes(rawNodes: unknown[]): unknown[] {
  const gates = new Map<string, LegacyGate>();
  for (const raw of rawNodes) {
    if (!isRecord(raw)) continue;
    if (raw.type !== "parallel_gate" && raw.type !== "sync_gate") continue;
    const id = nonEmptyString(raw.id);
    if (id == null) continue;
    const targets: string[] = [];
    for (const rawEdge of Array.isArray(raw.edges) ? (raw.edges as unknown[]) : []) {
      const to = isRecord(rawEdge) ? nonEmptyString(rawEdge.to) : undefined;
      if (to != null) targets.push(to);
    }
    gates.set(id, {
      targets,
      ...(raw.type === "sync_gate"
        ? { mergeStrategy: readJoinMergeStrategy(raw.merge_strategy) ?? "concatenate" }
        : { onFailure: readFanOutOnFailure(raw.on_failure) }),
    });
  }
  if (gates.size === 0) return rawNodes;
  console.warn(
    `[workflow-canvas] collapsing legacy gate nodes into edge semantics: ${[...gates.keys()].join(", ")}`,
  );

  /** First non-gate node ids downstream of `id`, following gate→gate chains. */
  const resolveTargets = (id: string, visited: Set<string>): string[] => {
    if (visited.has(id)) return [];
    visited.add(id);
    const gate = gates.get(id);
    if (gate == null) return [id];
    const out: string[] = [];
    for (const target of gate.targets) {
      for (const resolved of resolveTargets(target, visited)) {
        if (!out.includes(resolved)) out.push(resolved);
      }
    }
    return out;
  };

  // A sync gate's merge strategy lands on the join node(s) the gate fed into.
  const mergeStrategyByTarget = new Map<string, JoinMergeStrategy>();
  for (const [gateId, gate] of gates) {
    if (gate.mergeStrategy == null) continue;
    for (const target of resolveTargets(gateId, new Set())) {
      if (!mergeStrategyByTarget.has(target)) mergeStrategyByTarget.set(target, gate.mergeStrategy);
    }
  }

  const collapsed: unknown[] = [];
  for (const raw of rawNodes) {
    if (!isRecord(raw)) {
      collapsed.push(raw);
      continue;
    }
    if (raw.type === "parallel_gate" || raw.type === "sync_gate") continue;
    const id = nonEmptyString(raw.id);
    const nextEdges: unknown[] = [];
    const seenTargets = new Set<string>();
    let onFailure = readFanOutOnFailure(raw.on_failure);
    for (const rawEdge of Array.isArray(raw.edges) ? (raw.edges as unknown[]) : []) {
      const to = isRecord(rawEdge) ? nonEmptyString(rawEdge.to) : undefined;
      const gate = to != null ? gates.get(to) : undefined;
      if (to == null || gate == null) {
        if (to != null) {
          if (seenTargets.has(to)) continue;
          seenTargets.add(to);
        }
        nextEdges.push(rawEdge);
        continue;
      }
      onFailure ??= gate.onFailure;
      for (const resolved of resolveTargets(to, new Set())) {
        if (seenTargets.has(resolved)) continue;
        seenTargets.add(resolved);
        nextEdges.push({ to: resolved });
      }
    }
    const mergeStrategy =
      readJoinMergeStrategy(raw.merge_strategy) ??
      (id != null ? mergeStrategyByTarget.get(id) : undefined);
    collapsed.push({
      ...raw,
      ...(mergeStrategy != null ? { merge_strategy: mergeStrategy } : {}),
      ...(onFailure != null ? { on_failure: onFailure } : {}),
      edges: nextEdges,
    });
  }
  return collapsed;
}

function readLayout(value: unknown): Record<string, NodePosition> {
  if (!isRecord(value)) return {};
  const layout: Record<string, NodePosition> = {};
  for (const [id, pos] of Object.entries(value)) {
    if (!isRecord(pos)) continue;
    const x = finiteNumber(pos.x);
    const y = finiteNumber(pos.y);
    if (x == null || y == null) continue;
    layout[id] = { x, y };
  }
  return layout;
}

/**
 * Rebuild a `CanvasGraph` from a saved definition. Unknown node types are
 * skipped (not drawable yet) but preserved in the returned passthrough — see
 * the module docs. Positions come from `_layout`; nodes without an entry get a
 * simple left-to-right BFS auto-layout.
 *
 * `agentLabels` maps `agent_id` → display name (from the agent library) so
 * linked agent nodes can show their names; ids without a label still link.
 */
export function deserializeDefinition(
  definition: WorkflowDefinition | null | undefined,
  options: { agentLabels?: Record<string, string> } = {},
): DeserializedDefinition {
  const passthrough = createEmptyPassthrough();
  const triggers: CanvasTrigger[] = [];
  const agents: CanvasAgent[] = [];
  const humans: CanvasHuman[] = [];
  const fileUploads: CanvasFileUpload[] = [];
  const edges: WorkflowEdge[] = [];

  const rawNodes = collapseLegacyGateNodes(
    Array.isArray(definition?.nodes) ? (definition.nodes as unknown[]) : [],
  );
  const savedLayout = readLayout(definition?._layout);

  for (const [key, value] of Object.entries(definition ?? {})) {
    if (key === "nodes" || key === "_layout") continue;
    passthrough.rootExtras[key] = value;
  }

  // Pass 1 — partition drawable vs passthrough nodes.
  type DrawableRaw = { id: string; kind: DrawableKind; raw: Record<string, unknown> };
  const drawable: DrawableRaw[] = [];
  const drawableKind = new Map<string, DrawableKind>();
  for (const raw of rawNodes) {
    const id = isRecord(raw) ? nonEmptyString(raw.id) : undefined;
    const kind = isRecord(raw) ? drawableKindForType(nonEmptyString(raw.type)) : null;
    if (isRecord(raw) && id != null && kind != null && !drawableKind.has(id)) {
      drawable.push({ id, kind, raw });
      drawableKind.set(id, kind);
    } else {
      passthrough.nodes.push(raw);
      const passthroughId = isRecord(raw) ? nonEmptyString(raw.id) : undefined;
      if (passthroughId != null && savedLayout[passthroughId]) {
        passthrough.layout[passthroughId] = savedLayout[passthroughId];
      }
    }
  }

  // Pass 2 — edges + per-node passthrough attrs.
  for (const { id, kind, raw } of drawable) {
    for (const [key, value] of Object.entries(raw)) {
      if (OWNED_NODE_KEYS[kind].has(key)) continue;
      (passthrough.nodeAttrs[id] ??= {})[key] = value;
    }
    const rawEdges = Array.isArray(raw.edges) ? (raw.edges as unknown[]) : [];
    for (const rawEdge of rawEdges) {
      const to = isRecord(rawEdge) ? nonEmptyString(rawEdge.to) : undefined;
      const toKind = to != null ? drawableKind.get(to) : undefined;
      if (!isRecord(rawEdge) || to == null || toKind == null) {
        (passthrough.hiddenEdgesBySource[id] ??= []).push(rawEdge);
        continue;
      }
      if (edges.some((e) => e.fromId === id && e.toId === to)) continue;
      const label = raw.type === "condition" && typeof rawEdge.label === "string" ? rawEdge.label : undefined;
      edges.push({ id: edgeAttrsKey(id, to), fromKind: kind, fromId: id, toKind, toId: to, ...(label != null ? { label } : {}) });
      const attrs: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(rawEdge)) {
        if (key !== "to" && key !== "label") attrs[key] = value;
      }
      if (Object.keys(attrs).length > 0) passthrough.edgeAttrs[edgeAttrsKey(id, to)] = attrs;
    }
  }

  // Pass 3 — positions: saved layout, else longest-path layered auto-layout.
  const positions = new Map<string, NodePosition>();
  const needsLayout = drawable.filter(({ id }) => {
    if (savedLayout[id]) {
      positions.set(id, savedLayout[id]);
      return false;
    }
    return true;
  });
  if (needsLayout.length > 0) {
    // Longest-path layering — first placement for a graph that carries no
    // saved positions (the canvas never re-lays a graph out on its own).
    const depths = new Map<string, number>();
    const hasIncoming = new Set(edges.map((e) => e.toId));
    for (const { id } of drawable) depths.set(id, 0);
    const guard = drawable.length + 2;
    for (let pass = 0; pass < guard; pass += 1) {
      let changed = false;
      for (const edge of edges) {
        const next = (depths.get(edge.fromId) ?? 0) + 1;
        if (next > (depths.get(edge.toId) ?? 0)) {
          depths.set(edge.toId, next);
          changed = true;
        }
      }
      if (!changed) break;
    }
    for (const { id } of drawable) {
      if (!hasIncoming.has(id)) depths.set(id, 0);
    }
    const rowsByDepth = new Map<number, number>();
    for (const { id } of needsLayout) {
      const depth = depths.get(id) ?? 0;
      const row = rowsByDepth.get(depth) ?? 0;
      rowsByDepth.set(depth, row + 1);
      positions.set(id, {
        x: AUTO_LAYOUT_ORIGIN.x + depth * AUTO_LAYOUT_X_STEP + AUTO_LAYOUT_X_PAD,
        y: AUTO_LAYOUT_ORIGIN.y + row * AUTO_LAYOUT_Y_STEP + AUTO_LAYOUT_Y_PAD,
      });
    }
  }

  // Pass 4 — build canvas nodes.
  for (const { id, kind, raw } of drawable) {
    const pos = positions.get(id)!;
    if (kind === "trigger") {
      // Multi-kind trigger: `trigger_types` lists every kind that independently
      // starts a run of this graph (e.g. webhook + cron). Legacy saves before
      // multi-kind support used a single `trigger_type` string — read that as
      // a one-entry list.
      const rawKinds = Array.isArray(raw.trigger_types)
        ? (raw.trigger_types as unknown[]).filter((k): k is string => typeof k === "string")
        : typeof raw.trigger_type === "string"
          ? [raw.trigger_type]
          : [];
      const cron = nonEmptyString(raw.cron_expression);
      const cronTimezone = nonEmptyString(raw.timezone);
      const eventConfig = isRecord(raw.config) ? raw.config : {};
      const eventFilters = isRecord(eventConfig.filters) ? eventConfig.filters : {};
      const eventRepoFilter =
        typeof eventFilters["repo.full_name"] === "string"
          ? eventFilters["repo.full_name"]
          : undefined;
      const title = nonEmptyString(raw.title);
      const definitions: TriggerDefinition[] = rawKinds.map((backendKind, index) => {
        const isCron = backendKind === "cron";
        const isWebhook = backendKind === "webhook";
        const isFileUpload = backendKind === "file_upload";
        const isEvent = backendKind === "event";
        const isManual = backendKind === "manual";
        return {
          id: `${id}-def-${index}`,
          triggerAddKind: isCron
            ? "schedule"
            : isWebhook
              ? "webhook"
              : isFileUpload
                ? "file_upload"
                : isEvent
                  ? "event"
                  : isManual
                    ? "manual"
                    : "api",
          ...(isCron && cron != null
            ? {
                cronExpression: cron,
                ...(parseCronExpression(cron) ?? {}),
                ...(cronTimezone != null ? { scheduleTimezone: cronTimezone } : {}),
              }
            : {}),
          ...(isEvent
            ? {
                eventProvider:
                  typeof eventConfig.provider === "string" && eventConfig.provider.trim()
                    ? eventConfig.provider.trim()
                    : "github",
                eventName:
                  typeof eventConfig.event === "string" && eventConfig.event.trim()
                    ? eventConfig.event.trim()
                    : "issue_opened",
                ...(eventRepoFilter != null && eventRepoFilter.trim()
                  ? { eventRepoFilter: eventRepoFilter.trim() }
                  : {}),
              }
            : {}),
        };
      });
      const onFailure = readFanOutOnFailure(raw.on_failure);
      triggers.push({
        id,
        x: pos.x,
        y: pos.y,
        configured: true,
        ...(title != null ? { title } : {}),
        definitions: definitions.length > 0 ? definitions : [{ id: `${id}-def-0` }],
        ...(onFailure != null ? { onFailure } : {}),
      });
    } else if (kind === "agent") {
      const agentId = nonEmptyString(raw.agent_id);
      const promptOverride = nonEmptyString(raw.prompt_override);
      const nodeInput = nonEmptyString(raw.input);
      const outputFormat = nonEmptyString(raw.output_format);
      const enabledToolIds = Array.isArray(raw.enabled_tool_ids)
        ? raw.enabled_tool_ids.filter((t): t is string => typeof t === "string")
        : [];
      const variables = readStrings(raw.variables);
      const requiredInfo = readStrings(raw.required_info);
      const mergeStrategy = readJoinMergeStrategy(raw.merge_strategy);
      const onFailure = readFanOutOnFailure(raw.on_failure);
      agents.push({
        id,
        x: pos.x,
        y: pos.y,
        assigned: agentId != null,
        agentId,
        libraryName: agentId != null ? options.agentLabels?.[agentId] ?? tr("workflow.libraryAgent", "Library agent") : undefined,
        ...(promptOverride != null ? { promptOverride } : {}),
        ...(nodeInput != null ? { input: nodeInput } : {}),
        ...(outputFormat != null ? { outputFormat } : {}),
        ...(enabledToolIds.length > 0 ? { enabledToolIds } : {}),
        ...(variables.length > 0 ? { variables } : {}),
        ...(requiredInfo.length > 0 ? { requiredInfo } : {}),
        ...(mergeStrategy != null ? { mergeStrategy } : {}),
        ...(onFailure != null ? { onFailure } : {}),
        ...(raw.type === "condition" ? { condition: true } : {}),
      });
    } else if (kind === "human") {
      const mergeStrategy = readJoinMergeStrategy(raw.merge_strategy);
      const onFailure = readFanOutOnFailure(raw.on_failure);
      humans.push({
        id,
        x: pos.x,
        y: pos.y,
        prompt: nonEmptyString(raw.prompt),
        ...(mergeStrategy != null ? { mergeStrategy } : {}),
        ...(onFailure != null ? { onFailure } : {}),
      });
    } else if (kind === "file_upload") {
      const source = raw.type === "file_upload" ? readFileUploadSource(raw.source) : undefined;
      const destination = raw.type === "file_download" ? readFileDownloadDestination(raw.destination) : undefined;
      const mergeStrategy = readJoinMergeStrategy(raw.merge_strategy);
      const onFailure = readFanOutOnFailure(raw.on_failure);
      fileUploads.push({
        id,
        x: pos.x,
        y: pos.y,
        prompt: nonEmptyString(raw.prompt),
        ...(raw.type === "file_download" ? { download: true } : {}),
        ...(raw.preset === true || source || destination ? { preset: true } : {}),
        ...(source ? { source } : {}),
        ...(destination ? { destination } : {}),
        ...(mergeStrategy != null ? { mergeStrategy } : {}),
        ...(onFailure != null ? { onFailure } : {}),
      });
    }
  }

  return { graph: { triggers, agents, humans, fileUploads, edges }, passthrough };
}
