/**
 * Fetch orchestration for the global search overlay. Spec 3.8.
 *
 * Three separate mechanisms, and all three are needed:
 *  - 180ms debounce, so typing is not one request per keystroke.
 *  - A monotonic sequence number per request, so a slow response cannot
 *    overwrite a fast later one. This is the correctness guarantee.
 *  - An AbortController per request, so the slow one is actually cancelled.
 *    This is the bandwidth saving, not the correctness guarantee.
 *
 * The abort alone is not enough: fetch abort is best-effort, and a response
 * already queued when abort() runs still resolves. The sequence check is what
 * makes a lost race impossible to see.
 */
import { useCallback, useEffect, useRef, useState } from "react";

import {
  allUnavailableResponse,
  notSearchedResponse,
  mergeKnownCounts,
  SEARCH_DEBOUNCE_MS,
  SEARCH_FACET_ORDER,
  SEARCH_MIN_QUERY,
  searchRowKey,
  type SearchFacet,
  type SearchResponse,
  type SearchSort,
  type SearchSourceResult,
} from "~/lib/search-model";
import { mergeSearchSources, searchStreamId } from "~/lib/search-result-model";
import { searchUrl, takeWarmSearch } from "~/lib/search-warm";

export type UseGlobalSearch = {
  query: string;
  setQuery: (value: string) => void;
  facet: SearchFacet;
  setFacet: (facet: SearchFacet) => void;
  sort: SearchSort;
  setSort: (sort: SearchSort) => void;
  response: SearchResponse;
  loading: boolean;
  /** True while the effective query is under 2 characters. */
  zeroQuery: boolean;
  /**
   * The facet the opening page handed over, shown as a chip in the field so
   * the user can see where the search came from. Null when search opened
   * unscoped, and dropped for good once the user removes it or steers to
   * another facet: past that point the rail says what is being searched, and
   * a chip still naming the page would contradict it.
   */
  scope: SearchFacet | null;
  /** Removes the chip and widens the search to every source. */
  clearScope: () => void;
  settled: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
};

/** A page scopes a search by opening it on a facet; "all" is no scope. */
const scopeFor = (facet: SearchFacet): SearchFacet | null => (facet === "all" ? null : facet);

const requestKey = (facet: SearchFacet, sort: SearchSort, q: string) => `${facet} ${sort} ${q}`;

export function useGlobalSearch({
  open,
  initialFacet,
}: {
  open: boolean;
  initialFacet: SearchFacet;
}): UseGlobalSearch {
  const [query, setQueryState] = useState("");
  const [facet, setFacetState] = useState<SearchFacet>(initialFacet);
  const [sort, setSort] = useState<SearchSort>("recent");
  const [response, setResponse] = useState<SearchResponse>(() => notSearchedResponse(""));
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [responseKey, setResponseKey] = useState<string | null>(null);
  const [scope, setScope] = useState<SearchFacet | null>(() => scopeFor(initialFacet));

  const seqRef = useRef(0);
  const appliedRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const moreAbortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeKeyRef = useRef<string | null>(null);
  const activeFacetRef = useRef<SearchFacet>(initialFacet);
  const activeSortRef = useRef<SearchSort>("recent");
  const zeroCacheRef = useRef(new Map<string, SearchResponse>());
  const wasOpenRef = useRef(false);

  // Adopting a preselected facet during render, rather than in an effect, so a
  // re-open on a different facet issues one request instead of two. This is
  // React's documented "adjusting state when a prop changes" pattern.
  const [adoptedFacet, setAdoptedFacet] = useState<SearchFacet>(initialFacet);
  if (open && adoptedFacet !== initialFacet) {
    setAdoptedFacet(initialFacet);
    setFacetState(initialFacet);
    setScope(scopeFor(initialFacet));
  }

  const trimmed = query.trim();
  const zeroQuery = trimmed.length < SEARCH_MIN_QUERY;
  const effectiveQuery = zeroQuery ? "" : trimmed;
  const key = requestKey(facet, sort, effectiveQuery);

  const run = useCallback(
    (nextFacet: SearchFacet, nextSort: SearchSort, effectiveQ: string, cacheKey: string) => {
      moreAbortRef.current?.abort();
      moreAbortRef.current = null;
      setLoadingMore(false);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      // Incremented after the abort on purpose: the abort handler must not be
      // able to observe a sequence that has already moved on.
      const seq = ++seqRef.current;
      setLoading(true);
      // No `limit`: the server derives it from the facet, and a client-chosen
      // limit is one more thing to keep in step.
      (
        takeWarmSearch(effectiveQ, nextFacet, nextSort) ??
        fetch(searchUrl(effectiveQ, nextFacet, nextSort), {
          signal: controller.signal,
          credentials: "same-origin",
        }).then(async (res) => {
          if (!res.ok) throw new Error(`search ${res.status}`);
          return (await res.json()) as SearchResponse;
        })
      )
        .then((body) => {
          if (seq < appliedRef.current) return;
          appliedRef.current = seq;
          // Only zero keys are cached; a query result goes stale.
          if (effectiveQ === "") zeroCacheRef.current.set(cacheKey, body);
          // Switching facets re-requests one source and leaves the other five
          // unrun. The query has not changed, so what the last response knew
          // about them is still true and the rail keeps its counts.
          setResponse((previous) => mergeKnownCounts(previous, body));
          setResponseKey(cacheKey);
          setLoading(false);
        })
        .catch((error: unknown) => {
          // A newer request owns the loading flag; clearing it here would flash
          // the footer back to a count mid-type.
          if (error instanceof Error && error.name === "AbortError") return;
          if (seq < appliedRef.current) return;
          appliedRef.current = seq;
          // The route cannot fail, so reaching here means the network did.
          setResponse(allUnavailableResponse(effectiveQ));
          setResponseKey(cacheKey);
          setLoading(false);
        });
    },
    [],
  );

  // Closing aborts anything in flight and clears the result state, so
  // re-opening starts from the zero-query state. Spec 3.8.
  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    abortRef.current?.abort();
    abortRef.current = null;
    moreAbortRef.current?.abort();
    moreAbortRef.current = null;
    setLoadingMore(false);
    if (timerRef.current != null) clearTimeout(timerRef.current);
    timerRef.current = null;
    activeKeyRef.current = null;
    activeFacetRef.current = initialFacet;
    activeSortRef.current = "recent";
    zeroCacheRef.current.clear();
    setQueryState("");
    setSort("recent");
    setFacetState(initialFacet);
    setAdoptedFacet(initialFacet);
    setScope(scopeFor(initialFacet));
    setResponse(notSearchedResponse(""));
    setResponseKey(null);
    setLoading(false);
  }, [open, initialFacet]);

  useEffect(() => {
    if (!open) return;
    if (activeKeyRef.current === key) return;

    const cached = effectiveQuery === "" ? zeroCacheRef.current.get(key) : undefined;
    if (cached) {
      activeKeyRef.current = key;
      activeFacetRef.current = facet;
      activeSortRef.current = sort;
      abortRef.current?.abort();
      abortRef.current = null;
      moreAbortRef.current?.abort();
      moreAbortRef.current = null;
      setLoadingMore(false);
      appliedRef.current = ++seqRef.current;
      setResponse((previous) => mergeKnownCounts(previous, cached));
      setResponseKey(key);
      setLoading(false);
      return;
    }

    // A facet change and the first open fire immediately; only a keystroke is
    // debounced, because a facet change is a deliberate act.
    const immediate =
      activeKeyRef.current === null ||
      facet !== activeFacetRef.current ||
      sort !== activeSortRef.current;
    activeKeyRef.current = key;
    activeFacetRef.current = facet;
    activeSortRef.current = sort;

    if (immediate) {
      run(facet, sort, effectiveQuery, key);
      return;
    }

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      run(facet, sort, effectiveQuery, key);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (timerRef.current != null) clearTimeout(timerRef.current);
      timerRef.current = null;
    };
  }, [open, key, facet, sort, effectiveQuery, run]);

  // An unmount mid-debounce leaves nothing behind.
  useEffect(
    () => () => {
      abortRef.current?.abort();
      moreAbortRef.current?.abort();
      if (timerRef.current != null) clearTimeout(timerRef.current);
    },
    [],
  );

  const settled = !loading && responseKey === key;
  const nextSource =
    facet === "all"
      ? mergeSearchSources(response, sort).nextSource
      : response.sources[facet].next
        ? facet
        : null;
  const hasMore = settled && nextSource != null;
  const nextSourceRef = useRef(nextSource);
  nextSourceRef.current = nextSource;
  const responseRef = useRef(response);
  responseRef.current = response;

  const loadMore = useCallback(() => {
    const target = nextSourceRef.current;
    if (!target || moreAbortRef.current) return;
    const cursor = responseRef.current.sources[target].next;
    if (!cursor) return;
    const startedKey = activeKeyRef.current;
    const stream = searchStreamId(target, cursor);
    const controller = new AbortController();
    moreAbortRef.current = controller;
    setLoadingMore(true);
    const params = new URLSearchParams({
      q: effectiveQuery,
      facet: target,
      sort,
      cursor,
    });
    const settle = (
      update: (previous: SearchSourceResult, page: SearchSourceResult | null) => SearchSourceResult,
      body: SearchResponse | null,
    ) => {
      moreAbortRef.current = null;
      setLoadingMore(false);
      if (activeKeyRef.current !== startedKey) return;
      setResponse((previous) => {
        const sources = { ...previous.sources };
        for (const key of SEARCH_FACET_ORDER) {
          const previousNext = previous.sources[key].next;
          if (!previousNext || searchStreamId(key, previousNext) !== stream) continue;
          sources[key] = update(previous.sources[key], body ? body.sources[key] : null);
        }
        return { ...previous, sources };
      });
    };
    fetch(`/api/search?${params}`, {
      signal: controller.signal,
      credentials: "same-origin",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`search ${res.status}`);
        return (await res.json()) as SearchResponse;
      })
      .then((body) => {
        settle((previous, page) => {
          if (!page || page.state === "not-searched" || page.state === "unavailable") {
            return { ...previous, next: null };
          }
          const seen = new Set(previous.rows.map(searchRowKey));
          return {
            ...previous,
            rows: [...previous.rows, ...page.rows.filter((row) => !seen.has(searchRowKey(row)))],
            next: page.next ?? null,
          };
        }, body);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        settle((previous) => ({ ...previous, next: null }), null);
      });
  }, [sort, effectiveQuery]);

  const setFacet = useCallback((next: SearchFacet) => {
    setFacetState(next);
    setScope((current) => (current === next ? current : null));
  }, []);

  const clearScope = useCallback(() => {
    setScope(null);
    setFacetState("all");
  }, []);

  return {
    query,
    // No scheduling inside the setter; the effect that watches the request key
    // owns the timer, so the caret never lags behind typing.
    setQuery: setQueryState,
    facet,
    setFacet,
    sort,
    setSort,
    response,
    loading,
    zeroQuery,
    scope,
    clearScope,
    settled,
    hasMore,
    loadingMore,
    loadMore,
  };
}
