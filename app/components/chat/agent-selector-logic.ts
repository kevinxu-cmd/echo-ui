/**
 * Pure logic for the chat setup wizard's agent selector (step 1): search,
 * publisher filtering, sort derivation, and view persistence. Mirrors the
 * Agent Library published-tab semantics (see api.agent-library.tsx) so the
 * two surfaces stay in lockstep; the library's grid view reuses the blurb,
 * runs-label, and view-persistence helpers directly (with its own storage
 * key).
 */

import type { ColSort, SortDir } from "~/components/ui/molecules/sort-header";

export type SelectorPersona = {
  id: string;
  name: string;
  systemPrompt: string;
  iconName?: string | null;
  color?: string | null;
  tags: string[];
  usage: number | null;
  updatedAt: number | null;
  /** Resolved display name: "Echo", "you", or the creator's name. */
  publishedByName: string;
  ownedByUser: boolean;
  /** Universal (Echo-published) agent. */
  isDefault: boolean;
};

export type SelectorView = "grid" | "list";
export type SelectorSortOrder = "recent" | "name" | "runs";
export type SelectorSortKey = "name" | "runs" | "publishedBy" | "recent";
export type SelectorSortDir = SortDir;
export type SelectorColSort = ColSort<SelectorSortKey>;

export type PublisherOption = { value: string; label: string };

export const SELECTOR_VIEW_STORAGE_KEY = "echo.chat-agent-selector.view";

const NUMERIC_SORT_KEYS: ReadonlySet<SelectorSortKey> = new Set(["runs", "recent"]);

export function personaBlurb(systemPrompt: string, maxChars = 96): string {
  const text = systemPrompt.replace(/\s+/g, " ").trim();
  if (!text) return "Custom agent.";
  return text.length > maxChars ? `${text.slice(0, maxChars - 1).trimEnd()}…` : text;
}

function matchesPublisher(persona: SelectorPersona, publisher: string): boolean {
  if (publisher === "all") return true;
  if (publisher === "echo") return persona.isDefault;
  if (publisher === "mine") return persona.ownedByUser;
  if (publisher.startsWith("p:")) return persona.publishedByName === publisher.slice(2);
  return true;
}

export function filterPersonas(
  personas: SelectorPersona[],
  { query, publisher }: { query: string; publisher: string },
): SelectorPersona[] {
  const q = query.trim().toLowerCase();
  return personas.filter((persona) => {
    if (!matchesPublisher(persona, publisher)) return false;
    if (!q) return true;
    return (
      persona.name.toLowerCase().includes(q) ||
      persona.systemPrompt.toLowerCase().includes(q) ||
      persona.publishedByName.toLowerCase().includes(q) ||
      persona.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  });
}

export function derivePublisherOptions(personas: SelectorPersona[]): PublisherOption[] {
  const options: PublisherOption[] = [{ value: "all", label: "chat.allPublishers" }];
  if (personas.some((p) => p.isDefault)) options.push({ value: "echo", label: "Echo" });
  if (personas.some((p) => p.ownedByUser)) options.push({ value: "mine", label: "chat.myAgents" });
  const memberNames = [
    ...new Set(
      personas
        .filter((p) => !p.isDefault && !p.ownedByUser)
        .map((p) => p.publishedByName)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b));
  for (const name of memberNames) options.push({ value: `p:${name}`, label: name });
  return options;
}

export function deriveSelectorSort(
  override: SelectorColSort | null,
  order: SelectorSortOrder,
): SelectorColSort {
  if (override) return override;
  if (order === "name") return { key: "name", dir: "asc" };
  if (order === "runs") return { key: "runs", dir: "desc" };
  return { key: "recent", dir: "desc" };
}

export function nextSelectorColSort(current: SelectorColSort, key: SelectorSortKey): SelectorColSort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: NUMERIC_SORT_KEYS.has(key) ? "desc" : "asc" };
}

function comparePersonas(key: SelectorSortKey, a: SelectorPersona, b: SelectorPersona): number {
  switch (key) {
    case "name":
      return a.name.localeCompare(b.name);
    case "runs":
      return (a.usage ?? 0) - (b.usage ?? 0);
    case "publishedBy":
      return a.publishedByName.localeCompare(b.publishedByName);
    case "recent":
      return (a.updatedAt ?? 0) - (b.updatedAt ?? 0);
  }
}

export function sortPersonas(personas: SelectorPersona[], sort: SelectorColSort): SelectorPersona[] {
  const mul = sort.dir === "asc" ? 1 : -1;
  return [...personas].sort((a, b) => mul * comparePersonas(sort.key, a, b));
}

/** "1 run" / "1,234 runs", or null when usage is zero or unknown. */
export function runsCountLabel(usage: number | null, t?: (key: string, fallback: string, opts?: Record<string, unknown>) => string): string | null {
  const runs = usage ?? 0;
  if (runs <= 0) return null;
  const formatted = runs.toLocaleString("en-US");
  // A numeric `count` picks the plural form; a formatted string never matches `_one`.
  if (t) return t("agent.runCount", runs === 1 ? "{{formatted}} run" : "{{formatted}} runs", { count: runs, formatted });
  return `${formatted} run${runs === 1 ? "" : "s"}`;
}

/** Publisher fields for a raw FastAPI agent, resolved the way the Agent Library does. */
export function resolvePersonaPublishing(
  agent: { visibility?: string | null; created_by?: string | null; created_by_name?: string | null },
  userId: string,
): Pick<SelectorPersona, "publishedByName" | "ownedByUser" | "isDefault"> {
  if (agent.visibility === "universal") {
    return { publishedByName: "Echo", ownedByUser: false, isDefault: true };
  }
  if (agent.created_by === userId) {
    return { publishedByName: "you", ownedByUser: true, isDefault: false };
  }
  return {
    publishedByName: agent.created_by_name?.trim() || "Unknown",
    ownedByUser: false,
    isDefault: false,
  };
}

export function parseSelectorView(value: unknown): SelectorView | null {
  return value === "grid" || value === "list" ? value : null;
}

export function readStoredSelectorView(storageKey: string = SELECTOR_VIEW_STORAGE_KEY): SelectorView | null {
  if (typeof window === "undefined") return null;
  try {
    return parseSelectorView(window.localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

export function writeStoredSelectorView(view: SelectorView, storageKey: string = SELECTOR_VIEW_STORAGE_KEY): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey, view);
  } catch {
    // Private mode / quota errors are non-fatal; the toggle still works for the session.
  }
}
