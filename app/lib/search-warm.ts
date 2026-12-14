import type { SearchFacet, SearchResponse, SearchSort } from "~/lib/search-model";

export const SEARCH_WARM_FRESH_MS = 30_000;

type Warm = { at: number; response: Promise<SearchResponse> };

let warm: Warm | null = null;

export function searchUrl(q: string, facet: SearchFacet, sort: SearchSort): string {
  return `/api/search?q=${encodeURIComponent(q)}&facet=${facet}&sort=${sort}`;
}

function isFresh(entry: Warm | null, now: number): entry is Warm {
  return entry != null && now - entry.at < SEARCH_WARM_FRESH_MS;
}

export function warmGlobalSearch(now: number = Date.now()): void {
  if (isFresh(warm, now)) return;
  const response = fetch(searchUrl("", "all", "recent"), { credentials: "same-origin" }).then(
    async (res) => {
      if (!res.ok) throw new Error(`search ${res.status}`);
      return (await res.json()) as SearchResponse;
    },
  );
  const entry: Warm = { at: now, response };
  warm = entry;
  response.catch(() => {
    if (warm === entry) warm = null;
  });
}

export function takeWarmSearch(
  q: string,
  facet: SearchFacet,
  sort: SearchSort,
  now: number = Date.now(),
): Promise<SearchResponse> | null {
  if (q !== "" || facet !== "all" || sort !== "recent") return null;
  return isFresh(warm, now) ? warm.response : null;
}

export function resetWarmSearch(): void {
  warm = null;
}
