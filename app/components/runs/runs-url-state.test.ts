import { describe, expect, it } from "vitest";

import {
  DEFAULT_RUNS_QUERY,
  parseRunsQuery,
  rangeToDates,
  runsQueryIsFiltered,
  runsQueryToParams,
  toggleValue,
  totalPages,
  withRunsFilter,
} from "./runs-url-state";

const RUN_GRAIN = { ...DEFAULT_RUNS_QUERY, grain: "run" as const };

function parse(search: string) {
  return parseRunsQuery(new URLSearchParams(search));
}

describe("parseRunsQuery", () => {
  it("defaults to the last 30 days, newest first, page 1", () => {
    expect(parse("")).toEqual(DEFAULT_RUNS_QUERY);
  });

  it("reads every filter the table offers", () => {
    expect(
      parse(
        "grain=run&workflow=w1&status=failed&trigger=cron&range=7d&q=escalation&sort=duration&order=asc&page=3",
      ),
    ).toEqual({
      grain: "run",
      workflowIds: ["w1"],
      statuses: ["failed"],
      triggers: ["cron"],
      range: "7d",
      q: "escalation",
      sort: "duration",
      order: "asc",
      page: 3,
    });
  });

  it("falls back to the default rather than throwing on a junk value", () => {
    const parsed = parse(
      "grain=hourly&status=exploded&trigger=telepathy&range=forever&sort=vibes&order=sideways",
    );
    expect(parsed.grain).toBe("workflow");
    expect(parsed.statuses).toEqual([]);
    expect(parsed.triggers).toEqual([]);
    expect(parsed.range).toBe("30d");
    expect(parsed.sort).toBe("created_at");
    expect(parsed.order).toBe("desc");
  });

  it("reads a repeated param as several values of one filter", () => {
    const parsed = parse("status=failed&status=rejected&trigger=cron&trigger=webhook&workflow=w2&workflow=w1");
    expect(parsed.statuses).toEqual(["failed", "rejected"]);
    expect(parsed.triggers).toEqual(["cron", "webhook"]);
    expect(parsed.workflowIds).toEqual(["w1", "w2"]);
  });

  it("drops the junk values of a repeated param and keeps the good ones", () => {
    expect(parse("status=failed&status=exploded").statuses).toEqual(["failed"]);
  });

  it("refuses a page number that is not a positive integer", () => {
    expect(parse("page=0").page).toBe(1);
    expect(parse("page=-4").page).toBe(1);
    expect(parse("page=banana").page).toBe(1);
  });

  it("treats a whitespace-only query as no query", () => {
    expect(parse("q=%20%20").q).toBe("");
  });
});

describe("runsQueryToParams", () => {
  it("writes nothing for the default view, so the common URL stays clean", () => {
    expect(runsQueryToParams(DEFAULT_RUNS_QUERY).toString()).toBe("");
  });

  it("round-trips every non-default value", () => {
    const state = {
      grain: "run" as const,
      workflowIds: ["w1", "w2"],
      statuses: ["failed" as const, "rejected" as const],
      triggers: ["cron", "webhook"],
      range: "7d" as const,
      q: "escalation",
      sort: "duration" as const,
      order: "asc" as const,
      page: 3,
    };
    expect(parseRunsQuery(runsQueryToParams(state))).toEqual(state);
  });

  it("writes one set of picks as one URL, whatever order they were ticked in", () => {
    const a = runsQueryToParams({
      ...DEFAULT_RUNS_QUERY,
      statuses: ["rejected", "failed"],
      workflowIds: ["w2", "w1"],
    });
    const b = runsQueryToParams({
      ...DEFAULT_RUNS_QUERY,
      statuses: ["failed", "rejected"],
      workflowIds: ["w1", "w2"],
    });
    expect(a.toString()).toBe(b.toString());
    expect(a.getAll("status")).toEqual(["failed", "rejected"]);
  });

  it("trims the free text it writes, so two spellings of one search share a URL", () => {
    expect(runsQueryToParams({ ...DEFAULT_RUNS_QUERY, q: "  escalation  " }).get("q")).toBe(
      "escalation",
    );
  });
});

describe("withRunsFilter", () => {
  it("returns to page 1 whenever a filter changes", () => {
    const state = { ...DEFAULT_RUNS_QUERY, page: 7 };
    expect(withRunsFilter(state, { statuses: ["failed"] }).page).toBe(1);
  });
});

describe("toggleValue", () => {
  it("adds a value that is not picked and removes one that is", () => {
    expect(toggleValue(["failed"], "rejected")).toEqual(["failed", "rejected"]);
    expect(toggleValue(["failed", "rejected"], "failed")).toEqual(["rejected"]);
  });
});

describe("runsQueryIsFiltered", () => {
  it("counts any pick of a multi-select filter as narrowing", () => {
    expect(runsQueryIsFiltered(DEFAULT_RUNS_QUERY)).toBe(false);
    expect(runsQueryIsFiltered({ ...RUN_GRAIN, statuses: ["failed"] })).toBe(true);
    expect(runsQueryIsFiltered({ ...RUN_GRAIN, workflowIds: ["w1"] })).toBe(true);
    expect(runsQueryIsFiltered({ ...RUN_GRAIN, triggers: ["cron"] })).toBe(true);
  });
});

describe("rangeToDates", () => {
  const now = Date.parse("2026-09-17T12:00:00.000Z");

  it("sends a full instant, never a bare date", () => {
    const { dateFrom } = rangeToDates("7d", now);
    expect(dateFrom).toBe("2026-09-10T12:00:00.000Z");
    expect(dateFrom).not.toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("sends no lower bound for all time", () => {
    expect(rangeToDates("all", now).dateFrom).toBeNull();
  });

  it("never sends an upper bound, because the window always ends now", () => {
    expect(rangeToDates("30d", now)).not.toHaveProperty("dateTo");
  });
});

describe("runsQueryIsFiltered", () => {

  it("counts a widened range as a filter, so Clear can undo it", () => {
    expect(runsQueryIsFiltered({ ...RUN_GRAIN, range: "all" })).toBe(true);
  });

  it("ignores sort and page, which narrow nothing", () => {
    expect(
      runsQueryIsFiltered({ ...DEFAULT_RUNS_QUERY, sort: "duration", order: "asc", page: 4 }),
    ).toBe(false);
  });
});

describe("totalPages", () => {
  it("is at least one even with no runs, so the pager never reads 'of 0'", () => {
    expect(totalPages(0, 50)).toBe(1);
  });

  it("rounds a partial last page up", () => {
    expect(totalPages(51, 50)).toBe(2);
    expect(totalPages(100, 50)).toBe(2);
  });
});

describe("runsQueryIsFiltered", () => {
  it("does not count the grain as a filter", () => {
    expect(runsQueryIsFiltered({ ...DEFAULT_RUNS_QUERY, grain: "run" })).toBe(false);
  });
});
