/**
 * Telling published agents and workflows apart without folding any of them -
 * pure, DOM-free. Every publish is a separate, immutable item; these helpers
 * name each one (its version label), list its family (everything published
 * from the same draft) and say how two snapshots differ.
 *
 * Design: ai/FE/publish-identity-design.md.
 */
import { normalizeName } from "~/lib/publish-clash";

/** The fields every published item carries for identity, whichever kind it is. */
export type PublishedIdentity = {
  id: string;
  name: string;
  sourceDraftId: string | null;
  /** The draft version it was published from; null when the API does not say. */
  sourceVersionId: string | null;
  /** Epoch ms of the publish. */
  publishedAt: number | null;
};

/** A draft version as far as labels go: its id and its title ("v3"). */
export type DraftVersionRef = { id: string; title: string };

/**
 * The version label of a published item: the title of the draft version it
 * was published from, so it matches what the editor showed when Publish was
 * pressed. Null when the source version is unknown or no longer listed.
 */
export function versionLabel(
  item: Pick<PublishedIdentity, "sourceVersionId">,
  draftVersions: readonly DraftVersionRef[],
): string | null {
  if (!item.sourceVersionId) return null;
  const title = draftVersions.find((v) => v.id === item.sourceVersionId)?.title.trim();
  return title ? title : null;
}

function newestFirst(a: { publishedAt: number | null }, b: { publishedAt: number | null }): number {
  return (b.publishedAt ?? 0) - (a.publishedAt ?? 0);
}

/** Everything published from `draftId`, newest first. Empty for a null draft. */
export function draftFamily<T extends Pick<PublishedIdentity, "sourceDraftId" | "publishedAt">>(
  items: readonly T[],
  draftId: string | null,
): T[] {
  if (!draftId) return [];
  return items.filter((item) => item.sourceDraftId === draftId).sort(newestFirst);
}

/** Items from other drafts (or none) that carry the same name as `item`, newest first. */
export function alsoCalled<T extends Pick<PublishedIdentity, "id" | "name" | "sourceDraftId" | "publishedAt">>(
  items: readonly T[],
  item: Pick<PublishedIdentity, "id" | "name" | "sourceDraftId">,
): T[] {
  const name = normalizeName(item.name);
  if (!name) return [];
  return items
    .filter(
      (other) =>
        other.id !== item.id &&
        normalizeName(other.name) === name &&
        (item.sourceDraftId == null || other.sourceDraftId !== item.sourceDraftId),
    )
    .sort(newestFirst);
}

function sameDay(a: number, b: number, timeZone: string): boolean {
  const day = (ts: number) =>
    new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(new Date(ts));
  return day(a) === day(b);
}

/**
 * True when another item that looks like `item` (same draft or same name) was
 * published on the same calendar day, so the date alone cannot tell them apart.
 */
export function needsTimeOfDay(
  item: Pick<PublishedIdentity, "id" | "name" | "sourceDraftId" | "publishedAt">,
  items: readonly Pick<PublishedIdentity, "id" | "name" | "sourceDraftId" | "publishedAt">[],
  timeZone: string,
): boolean {
  if (item.publishedAt == null) return false;
  const name = normalizeName(item.name);
  return items.some(
    (other) =>
      other.id !== item.id &&
      other.publishedAt != null &&
      ((item.sourceDraftId != null && other.sourceDraftId === item.sourceDraftId) ||
        (name !== "" && normalizeName(other.name) === name)) &&
      sameDay(other.publishedAt, item.publishedAt as number, timeZone),
  );
}

// ---------------------------------------------------------------------------
// What changed between two snapshots

export type AgentSnapshot = {
  model: string;
  prompt: string;
  description: string;
  tags: readonly string[];
  tools: readonly string[];
  temperature?: number | null;
  maxTokens?: number | null;
};

export type ChangeClause =
  | { kind: "model"; from: string; to: string }
  | { kind: "toolsAdded"; tools: string[] }
  | { kind: "toolsRemoved"; tools: string[] }
  | { kind: "prompt"; added: number; removed: number }
  | { kind: "description" }
  | { kind: "tags" }
  | { kind: "settings" }
  | { kind: "trigger" }
  | { kind: "nodesAdded"; count: number }
  | { kind: "nodesRemoved"; count: number }
  | { kind: "agentsAdded"; agents: string[] }
  | { kind: "agentsRemoved"; agents: string[] };

/** Characters added and removed between two texts, by trimming their common prefix and suffix. */
export function textDelta(before: string, after: string): { added: number; removed: number } {
  let start = 0;
  const max = Math.min(before.length, after.length);
  while (start < max && before[start] === after[start]) start++;
  let end = 0;
  while (end < max - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
  return { added: after.length - start - end, removed: before.length - start - end };
}

function setDiff(before: readonly string[], after: readonly string[]): { added: string[]; removed: string[] } {
  const b = new Set(before);
  const a = new Set(after);
  return { added: [...a].filter((x) => !b.has(x)), removed: [...b].filter((x) => !a.has(x)) };
}

function sameSet(x: readonly string[], y: readonly string[]): boolean {
  const { added, removed } = setDiff(x, y);
  return added.length === 0 && removed.length === 0;
}

/**
 * How `after` differs from `before`, most salient first. Empty when they match.
 * A blank model or a null setting means "the default" on a draft version, which
 * a published copy has already resolved, so those compare only when both are set.
 */
export function describeAgentChanges(before: AgentSnapshot, after: AgentSnapshot): ChangeClause[] {
  const clauses: ChangeClause[] = [];
  if (before.model.trim() && after.model.trim() && before.model !== after.model) {
    clauses.push({ kind: "model", from: before.model, to: after.model });
  }
  const tools = setDiff(before.tools, after.tools);
  if (tools.added.length) clauses.push({ kind: "toolsAdded", tools: tools.added });
  if (tools.removed.length) clauses.push({ kind: "toolsRemoved", tools: tools.removed });
  if (before.prompt !== after.prompt) clauses.push({ kind: "prompt", ...textDelta(before.prompt, after.prompt) });
  if (before.description.trim() !== after.description.trim()) clauses.push({ kind: "description" });
  if (!sameSet(before.tags, after.tags)) clauses.push({ kind: "tags" });
  const differs = (x: number | null | undefined, y: number | null | undefined) => x != null && y != null && x !== y;
  if (differs(before.temperature, after.temperature) || differs(before.maxTokens, after.maxTokens)) {
    clauses.push({ kind: "settings" });
  }
  return clauses;
}

type DefinitionNode = { id?: unknown; type?: unknown; agent_id?: unknown; trigger_types?: unknown; cron_expression?: unknown; timezone?: unknown };

function nodesOf(definition: unknown): DefinitionNode[] {
  const nodes = (definition as { nodes?: unknown } | null | undefined)?.nodes;
  return Array.isArray(nodes) ? (nodes.filter((n) => n && typeof n === "object") as DefinitionNode[]) : [];
}

function triggerKey(nodes: DefinitionNode[]): string {
  return JSON.stringify(
    nodes
      .filter((n) => n.type === "trigger")
      .map((n) => [Array.isArray(n.trigger_types) ? [...n.trigger_types].sort() : [], n.cron_expression ?? null, n.timezone ?? null]),
  );
}

/**
 * How one workflow definition differs from another: trigger, nodes added or
 * removed (by id), and agents added or removed. `agentName` turns an agent id
 * into a display name; unknown ids fall back to the id.
 */
export function describeWorkflowChanges(
  before: unknown,
  after: unknown,
  agentName: (agentId: string) => string = (id) => id,
): ChangeClause[] {
  const b = nodesOf(before);
  const a = nodesOf(after);
  const clauses: ChangeClause[] = [];
  if (triggerKey(b) !== triggerKey(a)) clauses.push({ kind: "trigger" });
  const ids = (nodes: DefinitionNode[]) => nodes.filter((n) => n.type !== "trigger").map((n) => String(n.id));
  const nodes = setDiff(ids(b), ids(a));
  if (nodes.added.length) clauses.push({ kind: "nodesAdded", count: nodes.added.length });
  if (nodes.removed.length) clauses.push({ kind: "nodesRemoved", count: nodes.removed.length });
  const agentIds = (list: DefinitionNode[]) =>
    list.filter((n) => n.type === "agent" && typeof n.agent_id === "string" && n.agent_id).map((n) => n.agent_id as string);
  const agents = setDiff(agentIds(b), agentIds(a));
  if (agents.added.length) clauses.push({ kind: "agentsAdded", agents: agents.added.map(agentName) });
  if (agents.removed.length) clauses.push({ kind: "agentsRemoved", agents: agents.removed.map(agentName) });
  return clauses;
}

/** The trigger kinds and cron expression of a serialized workflow definition. */
export function definitionTrigger(definition: unknown): { kinds: string[]; cron: string | null } {
  const trigger = nodesOf(definition).find((node) => node.type === "trigger");
  const kinds = Array.isArray(trigger?.trigger_types)
    ? (trigger.trigger_types as unknown[]).filter((kind): kind is string => typeof kind === "string")
    : [];
  return { kinds, cron: typeof trigger?.cron_expression === "string" ? trigger.cron_expression : null };
}

// ---------------------------------------------------------------------------
// Names

/** "gemini/gemini-3.1-flash-lite" -> "gemini-3.1-flash-lite": the part people recognise. */
export function modelLabel(model: string): string {
  const trimmed = model.trim();
  const slash = trimmed.lastIndexOf("/");
  return slash >= 0 ? trimmed.slice(slash + 1) : trimmed;
}

/** "gmail.send_email" -> "Gmail send email": a readable tool name when no catalog label is at hand. */
export function toolLabel(toolId: string): string {
  const words = toolId.replace(/[._-]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : toolId;
}

/** The provider slug of a tool id ("gmail.send_email" -> "gmail"), deduplicated in first-seen order. */
export function toolProviders(toolIds: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const id of toolIds) {
    const slug = id.split(".")[0]?.trim();
    if (slug) seen.add(slug);
  }
  return [...seen];
}

/**
 * Up to two name suggestions that tell a new item apart from a look-alike,
 * built from what differs between them (`traits`, most telling first). A
 * trait the look-alike shares is skipped, and so is a name already taken.
 */
export function suggestNames(
  name: string,
  traits: readonly (string | null | undefined)[],
  otherTraits: readonly (string | null | undefined)[],
  takenNames: readonly string[],
): string[] {
  const base = name.trim();
  if (!base) return [];
  const taken = new Set(takenNames.map(normalizeName));
  const shared = new Set(otherTraits.filter(Boolean).map((t) => normalizeName(t as string)));
  const out: string[] = [];
  for (const trait of traits) {
    const value = trait?.trim();
    if (!value || shared.has(normalizeName(value))) continue;
    const candidate = `${base} (${value})`;
    if (taken.has(normalizeName(candidate)) || out.includes(candidate)) continue;
    out.push(candidate);
    if (out.length === 2) break;
  }
  return out;
}
