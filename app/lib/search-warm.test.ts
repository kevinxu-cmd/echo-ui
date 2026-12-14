import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { notSearchedResponse } from "~/lib/search-model";
import {
  resetWarmSearch,
  SEARCH_WARM_FRESH_MS,
  takeWarmSearch,
  warmGlobalSearch,
} from "~/lib/search-warm";

const body = notSearchedResponse("");
const fetchMock = vi.fn();

beforeEach(() => {
  resetWarmSearch();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("warmGlobalSearch", () => {
  it("fetches the zero-query All view once per freshness window", async () => {
    warmGlobalSearch(0);
    warmGlobalSearch(SEARCH_WARM_FRESH_MS - 1);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/search?q=&facet=all&sort=recent");
    await expect(takeWarmSearch("", "all", "recent", SEARCH_WARM_FRESH_MS - 1)).resolves.toEqual(body);
    warmGlobalSearch(SEARCH_WARM_FRESH_MS);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("serves only the zero-query All view in Most recent order", () => {
    warmGlobalSearch(0);

    expect(takeWarmSearch("renewal", "all", "recent", 1)).toBeNull();
    expect(takeWarmSearch("", "chats", "recent", 1)).toBeNull();
    expect(takeWarmSearch("", "all", "name", 1)).toBeNull();
    expect(takeWarmSearch("", "all", "recent", SEARCH_WARM_FRESH_MS)).toBeNull();
  });

  it("forgets a failed warm so the next open fetches", async () => {
    fetchMock.mockResolvedValueOnce(new Response("down", { status: 502 }));
    warmGlobalSearch(0);
    await expect(takeWarmSearch("", "all", "recent", 1)).rejects.toThrow("search 502");

    expect(takeWarmSearch("", "all", "recent", 1)).toBeNull();
    warmGlobalSearch(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
