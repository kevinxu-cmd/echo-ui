import { describe, expect, it } from "vitest";
import {
  dateRangeChipLabel,
  formatFilterDate,
  isoDateLocal,
  logsFilterChips,
  normalizeDateRange,
  searchChipQuery,
  workflowRunFilterChips,
} from "./audit-logs-filters";

const TODAY = new Date(2026, 6, 16);

describe("isoDateLocal", () => {
  it("formats as zero-padded YYYY-MM-DD", () => {
    expect(isoDateLocal(new Date(Date.UTC(2026, 0, 3, 12)), "UTC")).toBe("2026-01-03");
    // 20:00 UTC on Jan 3 is already Jan 4 in Taipei.
    expect(isoDateLocal(new Date(Date.UTC(2026, 0, 3, 20)), "Asia/Taipei")).toBe("2026-01-04");
  });
});

describe("normalizeDateRange", () => {
  it.each([
    ["2026-07-16", "2026-07-01", "2026-07-01", "2026-07-16"],
    ["2026-07-01", "2026-07-16", "2026-07-01", "2026-07-16"],
    ["2026-07-16", "", "2026-07-16", ""],
    ["", "2026-07-01", "", "2026-07-01"],
  ])("(%s, %s)", (from, to, dateFrom, dateTo) => {
    expect(normalizeDateRange(from, to)).toEqual({ dateFrom, dateTo });
  });
});

describe("date labels", () => {
  it.each([
    ["2026-07-03", "Jul 3"],
    ["2025-12-27", "Dec 27, 2025"],
    ["not-a-date", "not-a-date"],
  ])("formatFilterDate(%s) -> %s", (value, label) => {
    expect(formatFilterDate(value, TODAY)).toBe(label);
  });

  it.each([
    ["2026-07-10", "2026-07-16", "Jul 10 - Jul 16"],
    ["2026-07-01", "", "From Jul 1"],
    ["", "2026-07-15", "Until Jul 15"],
  ])("dateRangeChipLabel(%s, %s) -> %s", (from, to, label) => {
    expect(dateRangeChipLabel(from, to, TODAY)).toBe(label);
  });
});

describe("searchChipQuery", () => {
  it("trims and truncates long queries with an ellipsis", () => {
    expect(searchChipQuery("  hello  ")).toBe("hello");
    expect(searchChipQuery("a".repeat(40))).toBe(`${"a".repeat(23)}…`);
  });
});

describe("logsFilterChips", () => {
  const empty = {
    q: "",
    agentId: "",
    agentName: null,
    state: "",
    stateLabel: null,
    dateFrom: "",
    dateTo: "",
    today: TODAY,
  };

  it("returns one labeled chip per active filter, in control order", () => {
    expect(logsFilterChips(empty)).toEqual([]);
    expect(
      logsFilterChips({
        ...empty,
        q: "refund policy",
        agentId: "agent-1",
        agentName: "Support Agent",
        state: "mildDrift",
        stateLabel: "Mild drift",
        dateFrom: "2026-07-10",
        dateTo: "2026-07-16",
      }),
    ).toEqual([
      { key: "q", label: "Search: “refund policy”" },
      { key: "date", label: "Jul 10 - Jul 16" },
      { key: "agent", label: "Agent: Support Agent" },
      { key: "state", label: "State: Mild drift" },
    ]);
  });

  it("falls back when the agent id matches no known agent", () => {
    expect(logsFilterChips({ ...empty, agentId: "gone" })).toEqual([{ key: "agent", label: "Agent: Unknown agent" }]);
  });
});

describe("workflowRunFilterChips", () => {
  const empty = { q: "", status: "", statusLabel: null, dateFrom: "", dateTo: "", today: TODAY };

  it("orders chips search, date, status and falls back to the raw status", () => {
    expect(workflowRunFilterChips(empty)).toEqual([]);
    const chips = workflowRunFilterChips({
      ...empty,
      q: "escalation",
      status: "weird",
      dateFrom: "2026-08-01",
      dateTo: "2026-08-27",
    });
    expect(chips.map((c) => c.key)).toEqual(["q", "date", "status"]);
    expect(chips[2].label).toBe("Status: weird");
  });
});
