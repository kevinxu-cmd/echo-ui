import { describe, expect, it } from "vitest";

import {
  emptySearchResponse,
  notSearchedResponse,
  type SearchResponse,
  type SearchRow,
  type SearchSourceKey,
  type SearchSourceResult,
} from "./search-model";
import {
  buildSearchSections,
  compareSearchRows,
  mergeSearchSources,
  moveSearchCaret,
  nextSearchFacet,
  searchCaretEdge,
  searchEntries,
} from "./search-result-model";

function row(kind: SearchSourceKey, id: string, at = 0, title = id): SearchRow {
  return { id, kind, title, meta: "", href: `/${kind}/${id}`, glyph: { icon: "", color: null }, at };
}

function rows(kind: SearchSourceKey, n: number, at = 0): SearchRow[] {
  return Array.from({ length: n }, (_, i) => row(kind, `${kind}${i + 1}`, at - i));
}

function response(over: Partial<Record<SearchSourceKey, SearchSourceResult>>, base = emptySearchResponse("renewal")): SearchResponse {
  for (const [key, value] of Object.entries(over)) base.sources[key as SearchSourceKey] = value!;
  return base;
}

function ids(list: readonly SearchRow[]): string[] {
  return list.map((r) => r.id);
}

const ALL = { facet: "all", sort: "recent", pinned: [] } as const;

describe("compareSearchRows, Most recent", () => {
  it("orders by at descending and breaks a tie on the row key", () => {
    const list = [row("chats", "old", 1), row("workflows", "w1", 5), row("agents", "new", 9), row("agents", "a0", 5)];
    expect(ids([...list].sort(compareSearchRows("recent")))).toEqual(["new", "a0", "w1", "old"]);
  });
});

describe("compareSearchRows, A–Z", () => {
  const run = (id: string, at: number, title: string, sortTitle: string) => ({ ...row("runs", id, at, title), sortTitle });
  it.each([
    ["case-insensitive title", [row("chats", "c", 0, "charlie"), row("agents", "a", 0, "Alpha"), row("runs", "b", 0, "bravo")], ["a", "b", "c"]],
    ["digits as text like lower()", [row("runs", "r2", 0, "Sweep · run 2"), row("runs", "r10", 0, "Sweep · run 10")], ["r10", "r2"]],
    ["code point like COLLATE \"C\"", [row("documents", "e", 0, "Éclair"), row("documents", "z", 0, "zebra"), row("documents", "a", 0, "apple")], ["a", "z", "e"]],
    ["no-break space is not trimmed", [row("chats", "blank", 0, " "), row("chats", "nbsp", 0, "\u00a0")], ["nbsp", "blank"]],
    ["empty and whitespace titles last", [row("chats", "blank", 0, "  "), row("chats", "none", 0, ""), row("chats", "z", 0, "Zulu")], ["z", "blank", "none"]],
    ["title tie newest first", [row("agents", "a1", 1, "same"), row("workflows", "w1", 99, "Same")], ["w1", "a1"]],
    ["runs by workflow name then newest", [run("r2", 2, "Alpha · run 2", "Alpha"), run("r10", 10, "Alpha · run 10", "Alpha"), run("b1", 50, "Alpha Beta · run 1", "Alpha Beta")], ["r10", "r2", "b1"]],
  ] as const)("%s", (_name, list, expected) => {
    expect(ids([...list].sort(compareSearchRows("name")))).toEqual(expected);
  });
});

describe("mergeSearchSources", () => {
  it("holds back rows that sort after the last row of a source with more to load", () => {
    const merged = mergeSearchSources(
      response({
        agents: { rows: [row("agents", "a1", 100), row("agents", "a2", 60)], total: 30, state: "ok", next: "10" },
        workflows: { rows: [row("workflows", "w1", 80), row("workflows", "w2", 20)], total: 2, state: "ok", next: null },
      }),
      "recent",
    );
    expect(ids(merged.rows)).toEqual(["a1", "w1", "a2"]);
    expect(merged.nextSource).toBe("agents");
  });

  it("releases the held rows once the limiting source's next page lands", () => {
    const base = {
      workflows: { rows: [row("workflows", "w1", 80), row("workflows", "w2", 20)], total: 2, state: "ok" as const, next: null },
    };
    const loaded = mergeSearchSources(
      response({
        ...base,
        agents: {
          rows: [row("agents", "a1", 100), row("agents", "a2", 60), row("agents", "a3", 5)],
          total: 3,
          state: "ok",
          next: null,
        },
      }),
      "recent",
    );
    expect(ids(loaded.rows)).toEqual(["a1", "w1", "a2", "w2", "a3"]);
    expect(loaded.nextSource).toBeNull();
  });

  it("names the stream whose last row sorts earliest as the next source", () => {
    const merged = mergeSearchSources(
      response({
        agents: { rows: [row("agents", "a1", 100), row("agents", "a2", 40)], total: 20, state: "ok", next: "10" },
        documents: { rows: [row("documents", "d1", 90), row("documents", "d2", 70)], total: 20, state: "ok", next: "10" },
      }),
      "recent",
    );
    expect(ids(merged.rows)).toEqual(["a1", "d1", "d2"]);
    expect(merged.nextSource).toBe("documents");
  });

  it("keeps two sources apart when their offset cursors happen to match", () => {
    const merged = mergeSearchSources(
      response({
        agents: { rows: [row("agents", "a1", 100), row("agents", "a2", 90)], total: 20, state: "ok", next: "10" },
        documents: { rows: [row("documents", "d1", 50), row("documents", "d2", 10)], total: 20, state: "ok", next: "10" },
      }),
      "recent",
    );
    expect(ids(merged.rows)).toEqual(["a1", "a2"]);
    expect(merged.nextSource).toBe("agents");
  });

  it("blocks every row behind a stream that has a next cursor but no rows yet", () => {
    const merged = mergeSearchSources(
      response({
        agents: { rows: [row("agents", "a1", 100)], total: 1, state: "ok", next: null },
        workflows: { rows: [], total: null, state: "ok", next: "2:10" },
      }),
      "recent",
    );
    expect(merged.rows).toEqual([]);
    expect(merged.nextSource).toBe("workflows");
  });

  it("ignores a source that did not run, even if it carries a cursor", () => {
    const merged = mergeSearchSources(
      response(
        {
          agents: { rows: [row("agents", "a1", 10)], total: 1, state: "ok", next: null },
          workflows: { rows: [], total: null, state: "not-searched", next: "2:10" },
        },
        notSearchedResponse("renewal"),
      ),
      "recent",
    );
    expect(ids(merged.rows)).toEqual(["a1"]);
    expect(merged.nextSource).toBeNull();
  });
});

describe("buildSearchSections, pinned", () => {
  const pinned = [row("runs", "r2"), row("agents", "a9")];
  const res = () =>
    response({
      runs: { rows: [row("runs", "r1", 500), row("runs", "r2", 100)], total: 2, state: "ok", next: null },
    });

  it("heads the list with the pins and drops them from the results below", () => {
    const sections = buildSearchSections(res(), { ...ALL, pinned });
    expect(sections.map((section) => section.key)).toEqual(["pinned", "flat"]);
    expect(ids(sections[0].rows)).toEqual(["r2", "a9"]);
    expect(ids(sections[1].rows)).toEqual(["r1"]);
  });

  it("keeps only the facet's own pins in a facet view", () => {
    const sections = buildSearchSections(res(), { facet: "runs", sort: "recent", pinned });
    expect(ids(sections[0].rows)).toEqual(["r2"]);
    expect(ids(sections[1].rows)).toEqual(["r1"]);
  });
});

describe("buildSearchSections, All view", () => {
  it("renders one unheaded flat section mixing every source in sort order", () => {
    const sections = buildSearchSections(
      response({
        chats: { rows: [row("chats", "c1", 300)], total: 1, state: "ok", next: null },
        runs: { rows: [row("runs", "r1", 500), row("runs", "r2", 100)], total: 2, state: "ok", next: null },
      }),
      ALL,
    );
    expect(sections).toHaveLength(1);
    expect(sections[0].key).toBe("flat");
    expect(sections[0].headed).toBe(false);
    expect(ids(sections[0].rows)).toEqual(["r1", "c1", "r2"]);
  });

  it("collects every unavailable source's notice above the flat list", () => {
    const sections = buildSearchSections(
      response({
        chats: { rows: [], total: null, state: "unavailable" },
        runs: { rows: [row("runs", "r1", 1)], total: 1, state: "ok", next: null },
        documents: { rows: [], total: null, state: "unavailable" },
      }),
      ALL,
    );
    expect(sections).toHaveLength(1);
    expect(sections[0].notices).toEqual([
      { key: "chats", kind: "unavailable" },
      { key: "documents", kind: "unavailable" },
    ]);
    expect(ids(sections[0].rows)).toEqual(["r1"]);
  });

  it("renders no section when nothing matched and nothing failed", () => {
    expect(buildSearchSections(response({}), ALL)).toEqual([]);
  });
});

describe("buildSearchSections, one facet selected", () => {
  it("renders one headed section with the source's rows in server order", () => {
    const serverOrder = [row("agents", "b", 1, "Beta"), row("agents", "a", 9, "Alpha"), row("agents", "c", 5, "Gamma")];
    const sections = buildSearchSections(
      response({ agents: { rows: serverOrder, total: 60, state: "ok", next: "25" } }),
      { facet: "agents", sort: "name", pinned: [] },
    );
    expect(sections).toHaveLength(1);
    expect(sections[0]).toMatchObject({ key: "agents", headed: true, total: 60, state: "ok" });
    expect(ids(sections[0].rows)).toEqual(["b", "a", "c"]);
  });

  it("gives an ok facet no notice and an unavailable one only the unavailable notice", () => {
    const ok = buildSearchSections(
      response({ runs: { rows: rows("runs", 2), total: 2, state: "ok" } }),
      { facet: "runs", sort: "recent", pinned: [] },
    );
    expect(ok[0].notices).toEqual([]);
    const sections = buildSearchSections(
      response({ runs: { rows: [], total: null, state: "unavailable" } }),
      { facet: "runs", sort: "recent", pinned: [] },
    );
    expect(sections[0].notices).toEqual([{ key: "runs", kind: "unavailable" }]);
  });

  it("keeps the chosen facet's empty section so the user sees the empty state", () => {
    const sections = buildSearchSections(
      response({ documents: { rows: [], total: 0, state: "ok" } }),
      { facet: "documents", sort: "recent", pinned: [] },
    );
    expect(sections.map((s) => s.key)).toEqual(["documents"]);
  });
});

describe("searchEntries and the caret", () => {
  const sections = buildSearchSections(
    response({
      chats: { rows: [row("chats", "c1", 30), row("chats", "c2", 20)], total: 2, state: "ok", next: null },
      runs: { rows: [row("runs", "r1", 10)], total: 1, state: "ok", next: null },
      documents: { rows: [], total: null, state: "unavailable" },
    }),
    ALL,
  );
  const entries = searchEntries(sections);

  it("lists only rows, in the order the flat list shows them, skipping notices", () => {
    expect(sections[0].notices).toHaveLength(1);
    expect(entries.map((e) => e.id)).toEqual(["row:chats:c1", "row:chats:c2", "row:runs:r1"]);
    expect(entries.every((e) => e.kind === "row")).toBe(true);
  });

  it("moves with wrap-around, recovers a missing caret, and jumps to the edges", () => {
    expect(moveSearchCaret(entries, "row:chats:c2", 1)).toBe("row:runs:r1");
    expect(moveSearchCaret(entries, "row:runs:r1", 1)).toBe("row:chats:c1");
    expect(moveSearchCaret(entries, "row:chats:c1", -1)).toBe("row:runs:r1");
    expect(moveSearchCaret(entries, "row:chats:vanished", 1)).toBe("row:chats:c1");
    expect(moveSearchCaret(entries, null, -1)).toBe("row:runs:r1");
    expect(moveSearchCaret([], "anything", 1)).toBeNull();
    expect(searchCaretEdge(entries, "home")).toBe("row:chats:c1");
    expect(searchCaretEdge(entries, "end")).toBe("row:runs:r1");
    expect(searchCaretEdge([], "home")).toBeNull();
  });
});

describe("nextSearchFacet", () => {
  it("cycles the rail in both directions, wrapping through All", () => {
    expect(nextSearchFacet("all", 1)).toBe("chats");
    expect(nextSearchFacet("documents", 1)).toBe("all");
    expect(nextSearchFacet("all", -1)).toBe("documents");
    expect(nextSearchFacet("chats", -1)).toBe("all");
  });
});
