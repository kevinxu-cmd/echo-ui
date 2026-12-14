import { describe, expect, it } from "vitest";
import { formatCellDate } from "./cell-format";

describe("formatCellDate", () => {
  it.each([
    ["2026-08-28T14:02:00Z", "UTC", { date: "Aug 28", time: "14:02" }],
    ["2026-01-05T08:07:00Z", "UTC", { date: "Jan 5", time: "08:07" }],
    ["2026-10-22T16:30:00Z", "Asia/Taipei", { date: "Oct 23", time: "00:30" }],
  ])("formats %s in %s", (input, timeZone, expected) => {
    expect(formatCellDate(input, timeZone)).toEqual(expected);
  });
});
