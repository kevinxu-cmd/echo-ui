import { describe, expect, it } from "vitest";
import {
  logsChatSortField,
  logsChatTableSort,
  LOGS_SORT_FIELDS,
  parseLogsSort,
  sortedSearchParams,
} from "./audit-logs-list-sort";

describe("parseLogsSort", () => {
  it.each([
    ["", null],
    ["sort=bogus&order=asc", null],
    ["sort=avg_alignment_score&order=asc", { sort: "avg_alignment_score", order: "asc" }],
    ["sort=agent&order=desc", { sort: "agent", order: "desc" }],
    ["sort=started_at", { sort: "started_at", order: "desc" }],
    ["sort=total_rounds&order=up", { sort: "total_rounds", order: "desc" }],
    ["sort=title", { sort: "title", order: "asc" }],
    ["sort=agent&order=sideways", { sort: "agent", order: "asc" }],
  ])("%s", (query, expected) => {
    expect(parseLogsSort(new URLSearchParams(query))).toEqual(expected);
  });
});

describe("sortedSearchParams", () => {
  it.each([
    ["", "total_rounds", "desc"],
    ["sort=avg_alignment_score&order=asc", "total_rounds", "desc"],
    ["sort=started_at&order=desc", "title", "asc"],
    ["", "agent", "asc"],
    ["sort=avg_alignment_score&order=desc", "avg_alignment_score", "asc"],
    ["sort=avg_alignment_score&order=asc", "avg_alignment_score", "desc"],
    ["sort=title&order=asc", "title", "desc"],
  ] as const)("from %s clicking %s sorts %s", (current, field, order) => {
    const next = sortedSearchParams(new URLSearchParams(current), field);
    expect([next.get("sort"), next.get("order")]).toEqual([field, order]);
  });

  it("keeps filters, drops the cursor and leaves the input untouched", () => {
    const params = new URLSearchParams("q=hello&agent_id=a1&state=stable&cursor=abc&sort=title&order=asc");
    const next = sortedSearchParams(params, "title");
    expect(next.toString()).toBe("q=hello&agent_id=a1&state=stable&sort=title&order=desc");
    expect(params.get("cursor")).toBe("abc");
    expect(params.get("order")).toBe("asc");
  });
});

describe("chats table sort", () => {
  it("round-trips every backend field through the table column key", () => {
    expect(logsChatTableSort(null)).toBeNull();
    for (const field of LOGS_SORT_FIELDS) {
      const tableSort = logsChatTableSort({ sort: field, order: "desc" });
      expect(tableSort?.dir).toBe("desc");
      expect(logsChatSortField(tableSort!.key)).toBe(field);
    }
    expect(logsChatSortField("bogus")).toBe("started_at");
  });
});
