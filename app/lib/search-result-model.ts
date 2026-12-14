/**
 * Turns a `SearchResponse` into exactly what the overlay paints: the mixed All
 * list or one facet's section, their notice rows, and the flat ordered entry
 * list the keyboard caret walks. Spec 3.5, 3.6 and 3.7.
 *
 * Import-free, so the section order, the caps and the caret are testable
 * without a DOM. The order never changes with counts, because a list that
 * reorders under a moving keyboard caret is unusable.
 */
import {
  compareSearchTitles,
  searchRowKey,
  SEARCH_FACET_ORDER,
  SEARCH_RAIL_ORDER,
  type SearchFacet,
  type SearchResponse,
  type SearchRow,
  type SearchSort,
  type SearchSourceKey,
  type SearchSourceState,
} from "~/lib/search-model";

export type SearchSectionKey = SearchSourceKey | "flat" | "pinned";
export type SearchNoticeKind = "unavailable";
export type SearchNotice = { key: SearchSourceKey; kind: SearchNoticeKind };

export type SearchSection = {
  key: SearchSectionKey;
  headed: boolean;
  total: number | null;
  state: SearchSourceState;
  rows: SearchRow[];
  /** Non-selectable rows rendered above this section's results. */
  notices: SearchNotice[];
};

export type SearchEntry = { kind: "row"; id: string; row: SearchRow };

function sectionNotices(key: SearchSourceKey, state: SearchSourceState): SearchNotice[] {
  return state === "unavailable" ? [{ key, kind: "unavailable" }] : [];
}

export function compareSearchRows(sort: SearchSort): (a: SearchRow, b: SearchRow) => number {
  if (sort === "name") {
    return (a, b) =>
      compareSearchTitles(a.sortTitle ?? a.title, b.sortTitle ?? b.title) ||
      b.at - a.at ||
      searchRowKey(a).localeCompare(searchRowKey(b));
  }
  return (a, b) => b.at - a.at || searchRowKey(a).localeCompare(searchRowKey(b));
}

type MixedPage = { rows: SearchRow[]; nextSource: SearchSourceKey | null };

export function searchStreamId(key: SearchSourceKey, next: string): string {
  return `${key} ${next}`;
}

export function mergeSearchSources(response: SearchResponse, sort: SearchSort): MixedPage {
  const compare = compareSearchRows(sort);
  const keys = SEARCH_FACET_ORDER.filter((key) => response.sources[key].state !== "not-searched");
  const rows = keys.flatMap((key) => response.sources[key].rows).sort(compare);

  const streams = new Map<string, { source: SearchSourceKey; last: SearchRow | null }>();
  for (const key of keys) {
    const next = response.sources[key].next;
    if (!next) continue;
    const id = searchStreamId(key, next);
    const stream = streams.get(id) ?? { source: key, last: null };
    for (const row of response.sources[key].rows) {
      if (!stream.last || compare(row, stream.last) > 0) stream.last = row;
    }
    streams.set(id, stream);
  }
  if (streams.size === 0) return { rows, nextSource: null };

  let frontier: { source: SearchSourceKey; last: SearchRow | null } | null = null;
  for (const stream of streams.values()) {
    if (!stream.last) return { rows: [], nextSource: stream.source };
    if (!frontier || compare(stream.last, frontier.last!) < 0) frontier = stream;
  }
  return {
    rows: rows.filter((row) => compare(row, frontier!.last!) <= 0),
    nextSource: frontier!.source,
  };
}

export function buildSearchSections(
  response: SearchResponse,
  opts: { facet: SearchFacet; sort: SearchSort; pinned: readonly SearchRow[] },
): SearchSection[] {
  const { facet, sort } = opts;
  const pinnedRows = opts.pinned.filter((row) => facet === "all" || row.kind === facet);
  const pinnedKeys = new Set(pinnedRows.map(searchRowKey));
  const unpinned = (rows: readonly SearchRow[]) =>
    rows.filter((row) => !pinnedKeys.has(searchRowKey(row)));
  const pinnedSection: SearchSection[] = pinnedRows.length
    ? [
        {
          key: "pinned",
          headed: true,
          total: pinnedRows.length,
          state: "ok",
          rows: pinnedRows,
          notices: [],
        },
      ]
    : [];

  if (facet !== "all") {
    const source = response.sources[facet];
    return [
      ...pinnedSection,
      {
        key: facet,
        headed: true,
        total: source.total,
        state: source.state,
        rows: unpinned(source.rows),
        notices: sectionNotices(facet, source.state),
      },
    ];
  }

  const rows = unpinned(mergeSearchSources(response, sort).rows);
  const notices = SEARCH_FACET_ORDER.flatMap((key) =>
    sectionNotices(key, response.sources[key].state),
  );
  if (rows.length === 0 && notices.length === 0) return pinnedSection;
  return [...pinnedSection, { key: "flat", headed: false, total: null, state: "ok", rows, notices }];
}

export function searchEntries(sections: readonly SearchSection[]): SearchEntry[] {
  return sections.flatMap((section) =>
    section.rows.map((row) => ({ kind: "row" as const, id: `row:${searchRowKey(row)}`, row })),
  );
}

export function moveSearchCaret(
  entries: readonly SearchEntry[],
  activeId: string | null,
  delta: 1 | -1,
): string | null {
  if (entries.length === 0) return null;
  const index = activeId == null ? -1 : entries.findIndex((entry) => entry.id === activeId);
  if (index === -1) return (delta === 1 ? entries[0] : entries[entries.length - 1]).id;
  const next = (index + delta + entries.length) % entries.length;
  return entries[next].id;
}

export function searchCaretEdge(entries: readonly SearchEntry[], edge: "home" | "end"): string | null {
  if (entries.length === 0) return null;
  return (edge === "home" ? entries[0] : entries[entries.length - 1]).id;
}

export function nextSearchFacet(facet: SearchFacet, delta: 1 | -1): SearchFacet {
  const index = SEARCH_RAIL_ORDER.indexOf(facet);
  const from = index === -1 ? 0 : index;
  return SEARCH_RAIL_ORDER[(from + delta + SEARCH_RAIL_ORDER.length) % SEARCH_RAIL_ORDER.length];
}
