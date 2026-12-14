import i18n from "i18next";
import { describe, expect, it } from "vitest";

import {
  DEFAULT_LOGS_RANGE,
  previousWindow,
  rangeHref,
  rangeParams,
  rangeQuery,
  rangeWording,
  resolveLogsRange,
} from "~/utils/audit-logs-range";

const NOW = Date.UTC(2026, 8, 4, 18, 0, 0);

const params = (query: string) => new URLSearchParams(query);

describe("resolveLogsRange", () => {
  it("reads a relative range as the span behind now", () => {
    const range = resolveLogsRange(params("range=2h"), NOW);
    expect(range.token).toBe("2h");
    expect(range.toMs).toBe(NOW);
    expect(range.fromMs).toBe(NOW - 2 * 60 * 60 * 1000);
    expect(rangeWording(range).title).toBe(i18n.t("logs.last2Hours"));
    expect(range.explicit).toBe(true);
    expect(range.dateTo).toBe("2026-09-04T18:00:00.000Z");
    expect(range.dateFrom).toBe("2026-09-04T16:00:00.000Z");
  });

  it.each(["", "range=all"])("falls back from %j to the surface default without writing it into the URL", (query) => {
    const range = resolveLogsRange(params(query), NOW, DEFAULT_LOGS_RANGE);
    expect(range.token).toBe("7d");
    expect(range.explicit).toBe(false);
  });

  it("leaves a table with no fallback unbounded", () => {
    const range = resolveLogsRange(params(""), NOW);
    expect(range.token).toBeNull();
    expect(range.dateFrom).toBe("");
    expect(range.fromMs).toBeNull();
  });

  it("carries an explicit calendar range through as bare dates", () => {
    const range = resolveLogsRange(params("date_from=2026-08-01&date_to=2026-08-27"), NOW, null, "Asia/Taipei");
    expect(range.token).toBeNull();
    expect(range.dateFrom).toBe("2026-08-01");
    expect(range.dateTo).toBe("2026-08-27");
    expect(range.explicit).toBe(true);
    expect(range.toMs).toBe(Date.parse("2026-08-27T15:59:59.999Z"));
  });

  it("lets a relative range win over leftover date inputs", () => {
    const range = resolveLogsRange(params("range=1h&date_from=2026-08-01"), NOW);
    expect(range.token).toBe("1h");
    expect(range.dateFrom).not.toBe("2026-08-01");
  });

  it("labels a one-sided calendar range", () => {
    expect(rangeWording(resolveLogsRange(params("date_from=2026-08-01"), NOW), { now: NOW }).title).toBe(
      "From Aug 1",
    );
    expect(rangeWording(resolveLogsRange(params("date_to=2026-08-01"), NOW), { now: NOW }).title).toBe(
      "Until Aug 1",
    );
  });
});

describe("rangeHref", () => {
  it("keeps other filters but drops date inputs and the page cursor", () => {
    const href = rangeHref(params("q=refund&agent_id=a1&date_from=2026-08-01&date_to=2026-08-27&cursor=abc"), "2h");
    const next = new URL(href, "http://x").searchParams;
    expect(Object.fromEntries(next)).toEqual({ q: "refund", agent_id: "a1", range: "2h" });
  });
});

describe("what a drill and a fetch carry", () => {
  it("carries a relative range as its token and a calendar range as its two dates", () => {
    expect(rangeParams(resolveLogsRange(params("range=2h"), NOW))).toEqual({ range: "2h" });
    const range = resolveLogsRange(params("date_from=2026-08-01&date_to=2026-08-27"), NOW);
    expect(rangeParams(range)).toEqual({
      date_from: "2026-08-01",
      date_to: "2026-08-27",
    });
  });

  it("sends a picked day as instants, so the viewer's own day is the one queried", () => {
    const range = resolveLogsRange(params("date_from=2026-08-01&date_to=2026-08-27"), NOW, null, "Asia/Taipei");
    const { dateFrom, dateTo } = rangeQuery(range, "Asia/Taipei");

    expect(dateFrom).toBe("2026-07-31T16:00:00.000Z");
    expect(dateTo).toBe("2026-08-27T15:59:59.999Z");
    expect(new Date(dateFrom!).getTime()).toBe(range.fromMs);
    expect(new Date(dateTo!).getTime()).toBe(range.toMs);
  });

  it("passes a relative range through untouched - it is already an instant", () => {
    const range = resolveLogsRange(params("range=2h"), NOW);
    expect(rangeQuery(range, "UTC")).toEqual({
      dateFrom: new Date(NOW - 2 * 60 * 60 * 1000).toISOString(),
      dateTo: new Date(NOW).toISOString(),
    });
  });

  it("sends nothing at all for an unbounded window", () => {
    const range = resolveLogsRange(params(""), NOW);
    expect(rangeParams(range)).toEqual({});
    expect(rangeQuery(range, "UTC")).toEqual({ dateFrom: undefined, dateTo: undefined });
  });
});

describe("zoned calendar bounds", () => {
  it("reads a picked day in the tz param, not the process zone", () => {
    const range = resolveLogsRange(
      params("date_from=2026-08-01&date_to=2026-08-01&tz=Asia/Taipei"),
      NOW,
    );
    expect(range.fromMs).toBe(Date.UTC(2026, 6, 31, 16, 0, 0));
    expect(range.toMs).toBe(Date.UTC(2026, 7, 1, 16, 0, 0) - 1);
  });

  it("ends a 25-hour DST day at the next zoned midnight", () => {
    const range = resolveLogsRange(
      params("date_from=2026-11-01&date_to=2026-11-01&tz=America/New_York"),
      NOW,
    );
    expect(range.fromMs).toBe(Date.UTC(2026, 10, 1, 4, 0, 0));
    expect(range.toMs).toBe(Date.UTC(2026, 10, 2, 5, 0, 0) - 1);
    expect(rangeQuery(range, "America/New_York").dateTo).toBe("2026-11-02T04:59:59.999Z");
  });

  it("ends a 23-hour DST day at the next zoned midnight", () => {
    const range = resolveLogsRange(params("date_to=2026-03-08"), NOW);
    expect(rangeQuery(range, "America/New_York").dateTo).toBe("2026-03-09T03:59:59.999Z");
  });
});

describe("previousWindow", () => {
  const WINDOW = resolveLogsRange(params("range=7d"), NOW);

  it("returns the equal-length span immediately before the window", () => {
    const prev = previousWindow(WINDOW);
    expect(prev).not.toBeNull();
    expect(prev?.toMs).toBe(WINDOW.fromMs);
    expect((prev?.toMs ?? 0) - (prev?.fromMs ?? 0)).toBe(
      (WINDOW.toMs ?? 0) - (WINDOW.fromMs ?? 0),
    );
  });

  it("returns null when either end of the window is open", () => {
    expect(previousWindow({ ...WINDOW, fromMs: null })).toBeNull();
    expect(previousWindow({ ...WINDOW, toMs: null })).toBeNull();
  });
});

describe("rangeWording", () => {
  const i18nT = (key: string, fallback: string, values?: Record<string, string | number>) =>
    i18n.t(key, fallback, values);

  it("gives a relative range its title, in-sentence and comparison forms", () => {
    const words = rangeWording(resolveLogsRange(params("range=7d"), NOW), { t: i18nT });
    expect(words).toEqual({
      title: i18n.t("logs.last7Days"),
      phrase: i18n.t("logs.theLast7Days"),
      comparison: i18n.t("logs.thePrevious7Days"),
    });
  });

  it("compares a calendar range against the period before it", () => {
    const range = resolveLogsRange(params("date_from=2026-07-03&date_to=2026-07-10"), NOW);
    const words = rangeWording(range, { t: i18nT, now: NOW });
    expect(words.title).toBe("Jul 3 - Jul 10");
    expect(words.comparison).toBe("the period before Jul 3 - Jul 10");
  });

  it("formats calendar days in the page locale", () => {
    const range = resolveLogsRange(params("date_from=2026-07-03&date_to=2026-07-10"), NOW);
    expect(rangeWording(range, { locale: "zh-TW", now: NOW }).title).toBe("7月3日 - 7月10日");
  });

  it("still says something when there is no window at all", () => {
    expect(rangeWording(resolveLogsRange(params(""), NOW)).comparison).toBe(
      i18n.t("logs.thePreviousPeriod"),
    );
  });
});
