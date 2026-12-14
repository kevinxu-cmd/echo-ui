/**
 * Pure model + filtering logic for the editor palette sidebar
 * (`palette-sidebar.tsx`) — kept free of React so vitest covers it directly.
 */

import type { ToolAgent, ToolAgentAction } from "~/lib/workflows.mappers";

/**
 * What a palette item creates when clicked or dropped on the canvas.
 * Agent and integration items both create `kind: "agent"` canvas nodes with
 * the agent pre-bound (`agentId` may be absent for demo preset options).
 */
export type PaletteDragPayload =
  | { kind: "trigger" }
  | { kind: "human" }
  | { kind: "condition" }
  | { kind: "file_upload"; download?: boolean; preset?: boolean }
  | {
      kind: "agent";
      agentId?: string;
      label: string;
      /** Library agents only — description/placeholder; never written to promptOverride. */
      systemPrompt?: string;
    };

/**
 * Case-insensitive substring filter for the panel-wide palette search: matches
 * the label, the visible description, and `keywords` (what a row stands for but
 * does not print, such as a tool agent's providers and every action name).
 * Never the tooltip: its count and connection boilerplate would match every row.
 */
export function filterPaletteItems<
  T extends { label: string; description?: string; keywords?: readonly string[] },
>(items: readonly T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...items];
  return items.filter((item) =>
    [item.label, item.description, ...(item.keywords ?? [])].some((text) => text?.toLowerCase().includes(q)),
  );
}

/** Search keywords for a tool agent row: its description, providers, and all action names. */
export function toolAgentKeywords(
  toolAgent: Pick<ToolAgent, "description" | "providers" | "actions">,
): string[] {
  return [toolAgent.description, ...toolAgent.providers, ...toolAgent.actions.map(shortActionName)];
}

/**
 * One My Agents row: every copy published from one draft, newest first, so
 * `versions[0]` is the newest version. `key` is stable across republishes
 * (it names the draft), which is what a per-agent preference such as Hide keys on.
 */
export type AgentFamily<T> = { key: string; versions: readonly T[] };

type VersionedAgent = { id?: string; sourceDraftId?: string; publishedAt?: number };

/**
 * Republishing mints a new agent id from the same draft, so copies sharing a
 * `sourceDraftId` are versions of one agent. Agents without a draft id are
 * never grouped. Families keep the position their newest copy had in `items`,
 * and copies whose publish times tie keep their original order.
 */
export function groupAgentVersions<T extends VersionedAgent>(items: readonly T[]): AgentFamily<T>[] {
  const byKey = new Map<string, T[]>();
  items.forEach((item, index) => {
    const key = item.sourceDraftId ? `draft:${item.sourceDraftId}` : `agent:${item.id ?? `#${index}`}`;
    const versions = byKey.get(key);
    if (versions) versions.push(item);
    else byKey.set(key, [item]);
  });
  const families = [...byKey].map(([key, versions]) => ({
    key,
    versions: [...versions].sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)),
  }));
  return families.sort((a, b) => items.indexOf(a.versions[0]) - items.indexOf(b.versions[0]));
}

/**
 * Families with any version matching the search. `olderOnly` marks a family
 * whose current version does not match, so the panel opens its versions to
 * show where the match is instead of listing a row that seems not to match.
 */
export function filterAgentFamilies<T extends { label: string; description?: string }>(
  families: readonly AgentFamily<T>[],
  query: string,
): { family: AgentFamily<T>; olderOnly: boolean }[] {
  return families.flatMap((family) => {
    const hits = filterPaletteItems(family.versions, query);
    return hits.length === 0 ? [] : [{ family, olderOnly: !hits.includes(family.versions[0]) }];
  });
}

/** How many nodes on the canvas run any of `agentIds`. */
export function canvasNodesUsing(
  agentIds: readonly (string | undefined)[],
  canvasAgentIds: readonly (string | undefined)[],
): number {
  const ids = new Set(agentIds.filter(Boolean));
  return canvasAgentIds.filter((id) => id != null && ids.has(id)).length;
}

/** Task bundles wrap several providers; single-provider tool agents are plain integrations. */
export function isToolAgentBundle(toolAgent: Pick<ToolAgent, "providers">): boolean {
  return toolAgent.providers.length > 1;
}

/**
 * Representative provider slug for a tool-agent template's brand icon
 * (`ProviderIcon`). Single-provider agents use that provider; curated bundles
 * map to the mark that best stands for the whole set.
 */
const TOOL_AGENT_BUNDLE_ICON_SLUG: Record<string, string> = {
  "google-workspace": "google",
  "microsoft-365": "microsoft",
  "bundle-issue-triage": "github",
};

export function toolAgentIconSlug(
  toolAgent: Pick<ToolAgent, "slug" | "providers" | "iconName">,
): string {
  const bundle = TOOL_AGENT_BUNDLE_ICON_SLUG[toolAgent.slug];
  if (bundle) return bundle;
  if (toolAgent.providers.length > 0) return toolAgent.providers[0]!;
  const fromIcon = toolAgent.iconName?.trim();
  if (fromIcon) return fromIcon;
  return toolAgent.slug;
}

/** How many action names the palette tooltip lists before eliding with "…". */
const TOOLTIP_ACTION_NAMES = 4;

/**
 * Compact display name for one action: the registry name minus its
 * "Provider: " prefix, first letter capitalized ("Slack: send message" →
 * "Send message"). Falls back to the raw id when the name is empty.
 */
export function shortActionName(action: Pick<ToolAgentAction, "id" | "name">): string {
  const separator = action.name.indexOf(": ");
  const bare = (separator >= 0 ? action.name.slice(separator + 2) : action.name).trim();
  if (!bare) return action.id;
  return bare.charAt(0).toUpperCase() + bare.slice(1);
}

/**
 * Tooltip/title copy for an Integrations palette item: description + tool
 * count, then up to {@link TOOLTIP_ACTION_NAMES} action names.
 */
export function toolAgentTooltip(
  toolAgent: Pick<ToolAgent, "description" | "toolIds" | "actions"> &
    Partial<Pick<ToolAgent, "connected">>,
): string {
  const count = toolAgent.toolIds.length;
  const tools = `${count} tool${count === 1 ? "" : "s"}`;
  const description = toolAgent.description.trim();
  const base = description ? `${description} · ${tools}` : tools;
  const names = toolAgent.actions.slice(0, TOOLTIP_ACTION_NAMES).map(shortActionName);
  const ellipsis = toolAgent.actions.length > TOOLTIP_ACTION_NAMES ? ", …" : "";
  const body = names.length === 0 ? base : `${base}: ${names.join(", ")}${ellipsis}`;
  // Subtle hint only — the item stays droppable; runs error clearly instead.
  if (toolAgent.connected === false) {
    return `${body} - not connected; connect in Agent Settings`;
  }
  return body;
}
