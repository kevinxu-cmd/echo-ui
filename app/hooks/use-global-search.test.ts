import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  emptySearchResponse,
  type SearchResponse,
  type SearchRow,
  type SearchSourceKey,
  type SearchSourceResult,
} from "~/lib/search-model";
import { mergeSearchSources } from "~/lib/search-result-model";
import { resetWarmSearch, warmGlobalSearch } from "~/lib/search-warm";
import { useGlobalSearch } from "./use-global-search";

type Deferred = { resolve: (body: unknown) => void; signal: AbortSignal; url: string };

let pending: Deferred[] = [];

function installFetch() {
  pending = [];
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    return new Promise((resolve, reject) => {
      const signal = init!.signal as AbortSignal;
      pending.push({
        url,
        signal,
        resolve: (body) => resolve(Response.json(body) as never),
      });
      signal.addEventListener("abort", () => {
        const error = new Error("aborted");
        error.name = "AbortError";
        reject(error);
      });
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

let fetchMock: ReturnType<typeof installFetch>;

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  resetWarmSearch();
  fetchMock = installFetch();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function open() {
  return renderHook(() => useGlobalSearch({ open: true, initialFacet: "all" }));
}

/** Settle the zero-query request the hook issues on open. */
async function settleInitial() {
  await act(async () => {
    pending.shift()!.resolve(emptySearchResponse(""));
  });
}

describe("debounce", () => {
  it("issues no request until 180ms after the last keystroke", async () => {
    const { result } = open();
    await settleInitial();
    fetchMock.mockClear();

    act(() => result.current.setQuery("r"));
    act(() => result.current.setQuery("re"));
    act(() => result.current.setQuery("ren"));
    act(() => vi.advanceTimersByTime(179));
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toContain("q=ren");
  });

  it("makes no request for a query under two characters and keeps the zero state", async () => {
    const { result } = open();
    await settleInitial();
    fetchMock.mockClear();
    act(() => result.current.setQuery("r"));
    act(() => vi.advanceTimersByTime(1000));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.zeroQuery).toBe(true);
  });

  it("restores a cached zero-query result without a request when the query is cleared", async () => {
    const { result } = open();
    await settleInitial();
    act(() => result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    await act(async () => {
      pending.shift()!.resolve(emptySearchResponse("renewal"));
    });
    fetchMock.mockClear();
    act(() => result.current.setQuery(""));
    act(() => vi.advanceTimersByTime(1000));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.zeroQuery).toBe(true);
  });
});

describe("sequencing", () => {
  it("still discards the older response when the abort does not land", async () => {
    const resolvers: ((body: unknown) => void)[] = [];
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvers.push((body) => resolve(Response.json(body) as never));
        }),
    );
    const { result } = open();
    await act(async () => {
      resolvers.shift()!(emptySearchResponse(""));
    });

    act(() => result.current.setQuery("ren"));
    act(() => vi.advanceTimersByTime(180));
    const first = resolvers.shift()!;

    act(() => result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    const second = resolvers.shift()!;

    await act(async () => second(emptySearchResponse("renewal")));
    await act(async () => first(emptySearchResponse("ren")));

    expect(result.current.response.q).toBe("renewal");
  });
});

describe("cancellation", () => {
  it("aborts the in-flight request when a newer one starts", async () => {
    const { result } = open();
    await settleInitial();

    act(() => result.current.setQuery("ren"));
    act(() => vi.advanceTimersByTime(180));
    const first = pending[0]!;
    expect(first.signal.aborted).toBe(false);

    act(() => result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    expect(first.signal.aborted).toBe(true);
  });

  it("aborts in flight and clears state when the overlay closes", async () => {
    const { result, rerender } = renderHook(
      ({ open }) => useGlobalSearch({ open, initialFacet: "all" }),
      { initialProps: { open: true } },
    );
    await act(async () => {
      pending.shift()!.resolve(emptySearchResponse(""));
    });
    act(() => result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    const inFlight = pending[0]!;

    rerender({ open: false });
    expect(inFlight.signal.aborted).toBe(true);

    rerender({ open: true });
    expect(result.current.query).toBe("");
    expect(result.current.sort).toBe("recent");
    expect(result.current.facet).toBe("all");
  });

  it("does not clear loading on an abort, because a newer request owns it", async () => {
    const { result } = open();
    await settleInitial();
    act(() => result.current.setQuery("ren"));
    act(() => vi.advanceTimersByTime(180));
    act(() => result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    await waitFor(() => expect(result.current.loading).toBe(true));
  });
});

describe("facet and sort", () => {
  it("requests immediately on a facet change, with no debounce", async () => {
    const { result } = open();
    await settleInitial();
    act(() => result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    await act(async () => {
      pending.shift()!.resolve(emptySearchResponse("renewal"));
    });
    fetchMock.mockClear();

    act(() => result.current.setFacet("runs"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toContain("facet=runs");
  });

  it("re-requests immediately with the new sort on a sort change", async () => {
    const { result } = open();
    await settleInitial();
    fetchMock.mockClear();
    expect(result.current.sort).toBe("recent");
    act(() => result.current.setSort("name"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain("sort=name");
    expect(result.current.sort).toBe("name");
  });
});

describe("scope", () => {
  function openOn(initialFacet: "all" | "chats") {
    return renderHook(
      ({ isOpen, facet }) => useGlobalSearch({ open: isOpen, initialFacet: facet }),
      { initialProps: { isOpen: true, facet: initialFacet } },
    );
  }

  it("widens to every source when the scope is removed", async () => {
    const { result } = openOn("chats");
    await settleInitial();
    fetchMock.mockClear();
    act(() => result.current.clearScope());
    expect(result.current.scope).toBeNull();
    expect(result.current.facet).toBe("all");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toContain("facet=all");
  });

  it("drops the scope when the user steers to another facet, and does not bring it back", () => {
    const { result } = openOn("chats");
    act(() => result.current.setFacet("agents"));
    expect(result.current.scope).toBeNull();
    act(() => result.current.setFacet("chats"));
    expect(result.current.scope).toBeNull();
  });

  it("takes the opening facet as its scope and keeps it when that facet is chosen again", () => {
    const { result } = openOn("chats");
    expect(result.current.scope).toBe("chats");
    act(() => result.current.setFacet("chats"));
    expect(result.current.scope).toBe("chats");
  });

  it("adopts a new scope when re-opened from another page", () => {
    const { result, rerender } = openOn("all");
    expect(result.current.scope).toBeNull();
    rerender({ isOpen: false, facet: "all" });
    rerender({ isOpen: true, facet: "chats" });
    expect(result.current.scope).toBe("chats");
  });

  it("forgets the scope on close, so the next unscoped open shows no chip", () => {
    const { result, rerender } = openOn("chats");
    rerender({ isOpen: false, facet: "all" });
    rerender({ isOpen: true, facet: "all" });
    expect(result.current.scope).toBeNull();
    expect(result.current.facet).toBe("all");
  });
});

describe("failure", () => {
  it("applies an all-unavailable response on a non-ok status", async () => {
    const { result } = open();
    await settleInitial();
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response("nope", { status: 500 }) as never));
    act(() => result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    await waitFor(() => expect(result.current.response.sources.chats.state).toBe("unavailable"));
    expect(result.current.loading).toBe(false);
  });
});

describe("loadMore", () => {
  function pageBody(ids: string[], next: string | null) {
    const body = emptySearchResponse("");
    body.sources.agents = {
      rows: ids.map((id) => ({
        id,
        kind: "agents" as const,
        title: id,
        meta: "",
        href: `/agents/${id}`,
        glyph: { icon: "", color: null },
        at: 0,
      })),
      total: 30,
      state: "ok",
      next,
    };
    return body;
  }

  it("appends the next page for the selected facet and stops when there is none", async () => {
    const { result } = renderHook(() => useGlobalSearch({ open: true, initialFacet: "agents" }));
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => pending.shift()!.resolve(pageBody(["a1", "a2"], "2")));
    expect(result.current.hasMore).toBe(true);

    act(() => result.current.loadMore());
    expect(pending[0].url).toContain("cursor=2");
    await act(async () => pending.shift()!.resolve(pageBody(["a2", "a3"], null)));

    expect(result.current.response.sources.agents.rows.map((r) => r.id)).toEqual(["a1", "a2", "a3"]);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.loadingMore).toBe(false);
  });

  it("offers no next page while a typed query is still debouncing", async () => {
    const { result } = renderHook(() => useGlobalSearch({ open: true, initialFacet: "agents" }));
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => pending.shift()!.resolve(pageBody(["a1"], "1")));
    expect(result.current.hasMore).toBe(true);
    act(() => result.current.setQuery("renewal"));
    expect(result.current.hasMore).toBe(false);
  });

  it("drops a page that lands after the query changed", async () => {
    const { result } = renderHook(() => useGlobalSearch({ open: true, initialFacet: "agents" }));
    await waitFor(() => expect(pending).toHaveLength(1));
    await act(async () => pending.shift()!.resolve(pageBody(["a1"], "1")));

    act(() => result.current.loadMore());
    const stale = pending.shift()!;
    act(() => result.current.setSort("name"));
    expect(stale.signal.aborted).toBe(true);
    await act(async () => pending.shift()!.resolve(pageBody(["b1"], null)));
    expect(result.current.response.sources.agents.rows.map((r) => r.id)).toEqual(["b1"]);
  });
});

describe("loadMore in the All view", () => {
  function mixedRow(kind: SearchSourceKey, id: string, at: number): SearchRow {
    return { id, kind, title: id, meta: "", href: `/${kind}/${id}`, glyph: { icon: "", color: null }, at };
  }

  function body(q: string, over: Partial<Record<SearchSourceKey, SearchSourceResult>>): SearchResponse {
    const base = emptySearchResponse(q);
    for (const [key, value] of Object.entries(over)) base.sources[key as SearchSourceKey] = value!;
    return base;
  }

  function visible(result: { current: ReturnType<typeof useGlobalSearch> }) {
    const { response, sort } = result.current;
    return mergeSearchSources(response, sort).rows.map((r) => r.id);
  }

  async function openTyped(first: SearchResponse) {
    const hook = open();
    await settleInitial();
    act(() => hook.result.current.setQuery("renewal"));
    act(() => vi.advanceTimersByTime(180));
    await act(async () => pending.shift()!.resolve(first));
    return hook;
  }

  it("fetches the next page of the source limiting the merge and releases the held rows", async () => {
    const { result } = await openTyped(
      body("renewal", {
        agents: { rows: [mixedRow("agents", "a1", 100), mixedRow("agents", "a2", 60)], total: 3, state: "ok", next: "10" },
        workflows: { rows: [mixedRow("workflows", "w1", 80), mixedRow("workflows", "w2", 20)], total: 2, state: "ok", next: null },
      }),
    );
    expect(visible(result)).toEqual(["a1", "w1", "a2"]);
    expect(result.current.hasMore).toBe(true);

    fetchMock.mockClear();
    act(() => result.current.loadMore());
    const url = new URL(String(fetchMock.mock.calls[0]![0]), "http://x");
    expect(url.pathname).toBe("/api/search");
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: "renewal", facet: "agents", sort: "recent", cursor: "10" });

    await act(async () =>
      pending.shift()!.resolve(
        body("renewal", { agents: { rows: [mixedRow("agents", "a3", 5)], total: 3, state: "ok", next: null } }),
      ),
    );
    expect(result.current.response.sources.agents.rows.map((r) => r.id)).toEqual(["a1", "a2", "a3"]);
    expect(result.current.response.sources.workflows.rows.map((r) => r.id)).toEqual(["w1", "w2"]);
    expect(visible(result)).toEqual(["a1", "w1", "a2", "w2", "a3"]);
    expect(result.current.hasMore).toBe(false);
  });

  it("appends to chats on its cursor and leaves a source whose cursor merely matches alone", async () => {
    const { result } = await openTyped(
      body("renewal", {
        chats: { rows: [mixedRow("chats", "c1", 100)], total: null, state: "ok", next: "10" },
        documents: { rows: [mixedRow("documents", "d1", 50)], total: 20, state: "ok", next: "10" },
      }),
    );
    fetchMock.mockClear();
    act(() => result.current.loadMore());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]![0])).toContain("facet=chats");
    expect(String(fetchMock.mock.calls[0]![0])).toContain("cursor=10");

    await act(async () =>
      pending.shift()!.resolve(
        body("renewal", {
          chats: { rows: [mixedRow("chats", "c1", 100), mixedRow("chats", "c2", 80)], total: null, state: "ok", next: "20" },
          documents: { rows: [mixedRow("documents", "d9", 60)], total: 20, state: "ok", next: "20" },
        }),
      ),
    );
    expect(result.current.response.sources.chats.rows.map((r) => r.id)).toEqual(["c1", "c2"]);
    expect(result.current.response.sources.chats.next).toBe("20");
    expect(result.current.response.sources.documents.rows.map((r) => r.id)).toEqual(["d1"]);
    expect(result.current.response.sources.documents.next).toBe("10");
    expect(result.current.hasMore).toBe(true);
  });

  it.each([
    [
      "comes back unavailable",
      () =>
        Promise.resolve(
          Response.json(body("renewal", { agents: { rows: [], total: null, state: "unavailable" } })) as never,
        ),
    ],
    ["fails", () => Promise.resolve(new Response("nope", { status: 500 }) as never)],
  ])("stops a stream whose next page %s, keeping its rows", async (_label, respond) => {
    const { result } = await openTyped(
      body("renewal", {
        agents: { rows: [mixedRow("agents", "a1", 100)], total: 20, state: "ok", next: "10" },
      }),
    );
    fetchMock.mockImplementationOnce(respond);
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.loadingMore).toBe(false));
    expect(result.current.response.sources.agents.rows.map((r) => r.id)).toEqual(["a1"]);
    expect(result.current.response.sources.agents.next).toBeNull();
    expect(result.current.hasMore).toBe(false);
  });

  it("does not fire a second page request while one is in flight", async () => {
    const { result } = await openTyped(
      body("renewal", {
        agents: { rows: [mixedRow("agents", "a1", 100)], total: 20, state: "ok", next: "10" },
      }),
    );
    fetchMock.mockClear();
    act(() => result.current.loadMore());
    expect(result.current.loadingMore).toBe(true);
    act(() => result.current.loadMore());
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("warm start", () => {
  it("opens on the warmed zero-query response without a second request", async () => {
    const warmFetch = vi.fn(async () => Response.json(emptySearchResponse("")));
    vi.stubGlobal("fetch", warmFetch);
    warmGlobalSearch();

    const { result } = open();

    await waitFor(() => expect(result.current.settled).toBe(true));
    expect(warmFetch).toHaveBeenCalledTimes(1);
  });
});
