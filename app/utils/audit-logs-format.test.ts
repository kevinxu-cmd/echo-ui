import { describe, expect, it } from "vitest";
import { compactNumber, formatPercent, formatStartedAt } from "./audit-logs-format";

describe("compactNumber", () => {
  it.each([
    [9999, "9,999"],
    [10_000, "10K"],
    [12_940, "12.9K"],
    [128_400, "128K"],
    [999_400, "999K"],
    [1_200_000, "1.2M"],
    [4_200_000_000, "4.2B"],
    [-12_900, "-12.9K"],
    [Number.NaN, "-"],
    [Number.POSITIVE_INFINITY, "-"],
  ])("%d -> %s", (value, label) => {
    expect(compactNumber(value)).toBe(label);
  });
});

describe("formatPercent", () => {
  it.each([
    [0.286, "28.6%"],
    [0.007, "0.7%"],
    [0.25, "25%"],
    [1, "100%"],
    [Number.NaN, "-"],
  ])("%d -> %s", (rate, label) => {
    expect(formatPercent(rate)).toBe(label);
  });
});

describe("formatStartedAt", () => {
  const now = Date.UTC(2026, 6, 14, 12, 0, 0);

  it.each([
    ["2026-07-13T19:24:00Z", "UTC", /^Jul 13, 7:24\sPM$/],
    ["2025-01-05T09:05:00Z", "UTC", /^Jan 5, 2025, 9:05\sAM$/],
    ["2026-07-13T19:24:00Z", "Asia/Taipei", /^Jul 14, 3:24\sAM$/],
    ["not-a-date", "UTC", /^-$/],
  ])("%s in %s", (iso, zone, pattern) => {
    expect(formatStartedAt(iso, now, zone)).toMatch(pattern);
  });
});
