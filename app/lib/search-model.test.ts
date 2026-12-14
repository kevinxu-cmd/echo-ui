import { describe, expect, it } from "vitest";

import {
  allUnavailableResponse,
  anySourceDown,
  documentSizeLabel,
  emptySearchResponse,
  mergeKnownCounts,
  notSearchedResponse,
  parseSearchFacet,
  searchRunTitle,
  searchTotal,
  SEARCH_FACET_ORDER,
  SEARCH_RAIL_ORDER,
  type SearchRow,
} from "./search-model";

function row(over: Partial<SearchRow> = {}): SearchRow {
  return {
    id: "r1",
    kind: "chats",
    title: "Hello",
    meta: "Support Triage",
    href: "/chat/r1",
    glyph: { icon: "", color: null },
    at: 1,
    ...over,
  };
}

describe("parseSearchFacet", () => {
  it("accepts every rail value and falls back to all", () => {
    for (const facet of SEARCH_RAIL_ORDER) expect(parseSearchFacet(facet)).toBe(facet);
    expect(parseSearchFacet(null)).toBe("all");
    expect(parseSearchFacet(undefined)).toBe("all");
    expect(parseSearchFacet("")).toBe("all");
    expect(parseSearchFacet("nonsense")).toBe("all");
  });
});

describe("searchTotal", () => {
  it("sums only the sources that returned, and carries approximate across", () => {
    const response = emptySearchResponse("q");
    response.sources.chats = { rows: [row()], total: 3, state: "ok" };
    response.sources.agents = { rows: [row({ kind: "agents", id: "a1" })], total: null, state: "ok" };
    response.sources.runs = { rows: [], total: null, state: "unavailable" };
    expect(searchTotal(response)).toEqual({ value: 4, approximate: true });
  });

  it("keeps a source that did not run out of the total", () => {
    const response = notSearchedResponse("renewal");
    response.sources.runs = { rows: [], total: 7, state: "ok" };
    expect(searchTotal(response)).toEqual({ value: 7, approximate: false });
  });
});

describe("anySourceDown", () => {
  it("is true when any source is unavailable, false for all ok or not searched", () => {
    const ok = emptySearchResponse("q");
    expect(anySourceDown(ok)).toBe(false);
    expect(anySourceDown(notSearchedResponse("q"))).toBe(false);
    const partlyRun = notSearchedResponse("q");
    partlyRun.sources.chats = { rows: [], total: null, state: "unavailable" };
    expect(anySourceDown(partlyRun)).toBe(true);
    const one = emptySearchResponse("q");
    one.sources.chats = { rows: [], total: null, state: "unavailable" };
    expect(anySourceDown(one)).toBe(true);
    expect(anySourceDown(allUnavailableResponse("q"))).toBe(true);
  });
});

describe("searchRunTitle", () => {
  it("uses the run number, falling back to the workflow name alone when there is none", () => {
    expect(searchRunTitle("Renewal risk sweep", 4810)).toBe("Renewal risk sweep · run 4810");
    expect(searchRunTitle("Renewal risk sweep", null)).toBe("Renewal risk sweep");
    expect(searchRunTitle("Renewal risk sweep", 0)).toBe("Renewal risk sweep");
  });
});

describe("documentSizeLabel", () => {
  it("prefers pages, singularises one page, and falls back to characters", () => {
    expect(documentSizeLabel(12, 40000)).toBe("12 pages");
    expect(documentSizeLabel(1, 400)).toBe("1 page");
    expect(documentSizeLabel(null, 40000)).toBe("40,000 chars");
    expect(documentSizeLabel(0, 1)).toBe("1 char");
    expect(documentSizeLabel(null, null)).toBe("");
  });
});

describe("mergeKnownCounts", () => {
  const searched = (total: number) => ({ rows: [], total, state: "ok" as const });

  it("carries a previous count into a source that did not run this time", () => {
    const previous = notSearchedResponse("renewal");
    previous.sources.chats = searched(6);
    previous.sources.runs = searched(31);

    const next = notSearchedResponse("renewal");
    next.sources.runs = searched(31);

    const merged = mergeKnownCounts(previous, next);
    expect(merged.sources.chats).toEqual(searched(6));
    expect(merged.sources.runs).toEqual(searched(31));
  });

  it("does not carry anything across a query change", () => {
    const previous = notSearchedResponse("renewal");
    previous.sources.chats = searched(6);

    const next = notSearchedResponse("invoice");
    next.sources.runs = searched(2);

    const merged = mergeKnownCounts(previous, next);
    expect(merged.sources.chats.state).toBe("not-searched");
    expect(merged).toBe(next);
  });

  it("leaves a response alone when every source ran", () => {
    const previous = notSearchedResponse("renewal");
    previous.sources.chats = searched(6);

    const next = notSearchedResponse("renewal");
    for (const key of SEARCH_FACET_ORDER) next.sources[key] = searched(1);

    expect(mergeKnownCounts(previous, next)).toBe(next);
  });
});
