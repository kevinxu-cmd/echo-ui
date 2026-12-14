import { describe, expect, it } from "vitest";

import { formatCompactTokens, formatEditedDate, formatShortDate } from "./format";

describe("formatCompactTokens", () => {
  it.each([
    [999, "999"],
    [1000, "1k"],
    [1500, "1.5k"],
    [9999, "10k"],
    [786_432, "786k"],
    [999_499, "999k"],
    [999_500, "1M"],
    [1_048_576, "1.05M"],
    [Number.NaN, "0"],
    [-5, "0"],
  ])("%d -> %s", (count, label) => {
    expect(formatCompactTokens(count)).toBe(label);
  });
});

describe("date formatters", () => {
  // 20:00 UTC on Oct 22 is already Oct 23 in Taipei: the zone, not the runtime, picks the day.
  const lateUtc = Date.UTC(2026, 9, 22, 20);

  it("formatShortDate dates in the given zone", () => {
    expect(formatShortDate(lateUtc, "UTC")).toBe("Oct 22");
    expect(formatShortDate(lateUtc, "Asia/Taipei")).toBe("Oct 23");
  });

  it("formatEditedDate dates in the given zone", () => {
    expect(formatEditedDate(lateUtc, "UTC")).toBe("Oct 22, 2026");
    expect(formatEditedDate(lateUtc, "Asia/Taipei")).toBe("Oct 23, 2026");
  });
});
