/**
 * The wire contract for `GET /api/search`. Spec 3.9.
 *
 * This module is deliberately import-free apart from one type-only import, so
 * the BFF fan-out, the resource route and the overlay component all share one
 * definition of the shape without any of them dragging the others' dependencies
 * along. No React, no `.server`, no icon library.
 *
 * The one rule worth holding: `total: null` means "unknown", not zero. A source
 * sets a number only when it knows the true total; otherwise the count is
 * derived from the rows that came back and renders with a trailing `+`.
 */
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";

export type SearchSourceKey = "chats" | "runs" | "agents" | "workflows" | "documents";
export type SearchFacet = "all" | SearchSourceKey;
/**
 * `not-searched` is not a failure. Selecting one facet runs only that source,
 * so the other four never ran, and a source that never ran has no count. It
 * exists because the alternative is rendering `0`, which is indistinguishable
 * from a real zero and tells the reader there are no matching chats when there
 * are eight.
 */
export type SearchSourceState = "ok" | "unavailable" | "not-searched";
export type SearchSort = "recent" | "name";

export type SearchRow = {
  id: string;
  kind: SearchSourceKey;
  title: string;
  /** Composed on the server, carries no time. The Chats row's relative time is
   *  appended by the component, because relative time is locale-sensitive and a
   *  server-rendered one is a React 19 hydration trap. */
  meta: string;
  href: string;
  /** `icon` is a Lucide icon name, or `""` when the entity has none configured.
   *  `color` is null for the neutral (non-agent) rows. */
  glyph: { icon: string; color: string | null };
  /** Epoch milliseconds. The Most recent sort key. */
  at: number;
  /** Workflow run rows only: rendered as a status chip instead of meta text. */
  status?: WorkflowRunStatus;
  sortTitle?: string;
};

export type SearchSourceResult = {
  rows: SearchRow[];
  total: number | null;
  state: SearchSourceState;
  next?: string | null;
};
export type SearchResponse = { q: string; sources: Record<SearchSourceKey, SearchSourceResult> };
export type SearchCount = { value: number; approximate: boolean };

/** Spec 3.3. Fixed, and never reordered by counts: a list that reorders under a
 *  moving keyboard caret is unusable. */
export const SEARCH_FACET_ORDER: readonly SearchSourceKey[] = [
  "chats",
  "runs",
  "agents",
  "workflows",
  "documents",
] as const;

export const SEARCH_RAIL_ORDER: readonly SearchFacet[] = ["all", ...SEARCH_FACET_ORDER] as const;

export const SEARCH_ALL_PAGE_SIZE = 15;
export const SEARCH_FACET_SECTION_CAP = 25;
/** Below this many characters the overlay stays in its zero-query state. */
export const SEARCH_MIN_QUERY = 2;
export const SEARCH_DEBOUNCE_MS = 180;
export function compareSearchTitles(left: string, right: string): number {
  const a = Array.from(left.replace(/^[ \t\n\r\v\f]+|[ \t\n\r\v\f]+$/g, "").toLowerCase());
  const b = Array.from(right.replace(/^[ \t\n\r\v\f]+|[ \t\n\r\v\f]+$/g, "").toLowerCase());
  if (!a.length !== !b.length) return a.length ? -1 : 1;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const diff = a[i].codePointAt(0)! - b[i].codePointAt(0)!;
    if (diff !== 0) return diff;
  }
  return a.length - b.length;
}

export function parseSearchSort(value: string | null | undefined): SearchSort {
  return value === "name" ? "name" : "recent";
}

export function parseSearchFacet(value: string | null | undefined): SearchFacet {
  return SEARCH_RAIL_ORDER.includes(value as SearchFacet) ? (value as SearchFacet) : "all";
}

export function unavailableSource(): SearchSourceResult {
  return { rows: [], total: null, state: "unavailable" };
}

export function emptySource(): SearchSourceResult {
  return { rows: [], total: 0, state: "ok" };
}

export function notSearchedSource(): SearchSourceResult {
  return { rows: [], total: null, state: "not-searched" };
}

function buildSources(make: () => SearchSourceResult): Record<SearchSourceKey, SearchSourceResult> {
  return {
    chats: make(),
    runs: make(),
    agents: make(),
    workflows: make(),
    documents: make(),
  };
}

export function emptySearchResponse(q: string): SearchResponse {
  return { q, sources: buildSources(emptySource) };
}

export function allUnavailableResponse(q: string): SearchResponse {
  return { q, sources: buildSources(unavailableSource) };
}

/** The orchestrator's starting point: nothing has run yet, so nothing claims a
 *  count. Sources the planner picks overwrite their own entry. */
export function notSearchedResponse(q: string): SearchResponse {
  return { q, sources: buildSources(notSearchedSource) };
}

/**
 * Carry forward what the previous response already knew.
 *
 * Selecting a facet re-requests only that source, which would otherwise blank
 * every other count in the rail. The query has not changed when you merely
 * switch facets, so the previous response's counts are still exactly right and
 * the rail stays informative instead of going quiet.
 *
 * Only sources that did not run this time are carried, and only when the two
 * responses are for the same query. Rows come along with the count because
 * `buildSearchSections` reads rows for the selected facet alone - a carried
 * source is never the selected one, so its rows are never rendered.
 */
export function mergeKnownCounts(previous: SearchResponse, next: SearchResponse): SearchResponse {
  if (previous.q !== next.q) return next;
  let changed = false;
  const sources = { ...next.sources };
  for (const key of SEARCH_FACET_ORDER) {
    if (next.sources[key].state !== "not-searched") continue;
    if (previous.sources[key].state === "not-searched") continue;
    sources[key] = previous.sources[key];
    changed = true;
  }
  return changed ? { q: next.q, sources } : next;
}

/** Rule R5 in code, and the only place the `+` decision is made. */
export function sourceCount(source: SearchSourceResult): SearchCount {
  return source.total != null
    ? { value: source.total, approximate: false }
    : { value: source.rows.length, approximate: true };
}

export function searchTotal(response: SearchResponse): SearchCount {
  let value = 0;
  let approximate = false;
  for (const key of SEARCH_FACET_ORDER) {
    const source = response.sources[key];
    // A source that failed has no count, and one that never ran has none
    // either. Neither may contribute a silent zero to the All total.
    if (source.state === "unavailable" || source.state === "not-searched") continue;
    const count = sourceCount(source);
    value += count.value;
    approximate ||= count.approximate;
  }
  return { value, approximate };
}

export function anySourceDown(response: SearchResponse): boolean {
  return SEARCH_FACET_ORDER.some((key) => {
    const state = response.sources[key].state;
    // `not-searched` is a deliberate omission, not a fault, so it must not
    // raise the footer's "some sources could not be searched" warning.
    return state === "unavailable";
  });
}

/**
 * Mirrors `runNumberLabel` in `workflow-view.ts`, inlined so this module stays
 * import-free. The visible `run` is lowercase to match the artboard's
 * `Renewal risk sweep · run 4810`.
 */
export function searchRunTitle(workflowName: string, runNumber: number | null | undefined): string {
  return runNumber != null && runNumber > 0 ? `${workflowName} · run ${runNumber}` : workflowName;
}

function countLabel(value: number, singular: string, plural: string): string {
  return `${value.toLocaleString("en-US")} ${value === 1 ? singular : plural}`;
}

export function documentSizeLabel(
  pageCount: number | null | undefined,
  charCount: number | null | undefined,
): string {
  if (typeof pageCount === "number" && Number.isFinite(pageCount) && pageCount > 0) {
    return countLabel(pageCount, "page", "pages");
  }
  if (typeof charCount === "number" && Number.isFinite(charCount) && charCount > 0) {
    return countLabel(charCount, "char", "chars");
  }
  return "";
}

export function searchRowKey(row: Pick<SearchRow, "kind" | "id">): string {
  return `${row.kind}:${row.id}`;
}
