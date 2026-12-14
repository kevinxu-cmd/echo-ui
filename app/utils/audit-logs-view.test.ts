import { describe, expect, it } from "vitest";
import {
  averageOrNull,
  clampLimitParam,
  formatRoundTime,
  mergeRoundSummaries,
  parseRoundIndexParam,
  promptPreview,
  promptSnippet,
  roundTooltip,
} from "./audit-logs-view";

describe("mergeRoundSummaries", () => {
  it("sorts by round and dedupes with the incoming page winning", () => {
    const merged = mergeRoundSummaries(
      [
        { round: 5, alignmentScore: 50 },
        { round: 1, alignmentScore: 20 },
      ],
      [
        { round: 1, alignmentScore: 99 },
        { round: 3 },
      ],
    );
    expect(merged).toEqual([{ round: 1, alignmentScore: 99 }, { round: 3 }, { round: 5, alignmentScore: 50 }]);
  });
});

describe("averageOrNull", () => {
  it.each([
    [0, 0, null],
    [72.4, 0, null],
    [72.4, -1, null],
    [Number.NaN, 5, null],
    [Number.POSITIVE_INFINITY, 5, null],
    [null, 3, null],
    [0, 3, 0],
    [72.4, 1, 72.4],
  ] as [number | null, number, number | null][])("(%s, %d) -> %s", (avg, count, expected) => {
    expect(averageOrNull(avg, count)).toBe(expected);
  });
});

describe("formatRoundTime", () => {
  it("formats a valid timestamp and nulls a missing or bad one", () => {
    expect(formatRoundTime("2026-07-13T19:24:05Z", "UTC")).toBe("7:24:05 PM");
    expect(formatRoundTime("2026-07-13T19:24:05Z", "Asia/Taipei")).toBe("3:24:05 AM");
    expect(formatRoundTime(null, "UTC")).toBeNull();
    expect(formatRoundTime("", "UTC")).toBeNull();
    expect(formatRoundTime("not-a-date", "UTC")).toBeNull();
  });
});

describe("prompt text", () => {
  it("previews the trimmed user turn or a dash", () => {
    expect(promptPreview({ userContent: "  hello there  " })).toBe("hello there");
    expect(promptPreview({ userContent: "  " })).toBe("-");
    expect(promptPreview({})).toBe("-");
  });

  it("collapses whitespace and ellipsizes past the limit without a trailing space", () => {
    expect(promptSnippet("a\n  b\t c")).toBe("a b c");
    expect(promptSnippet("aaaa bbbb", 6)).toBe("aaaa…");
  });
});

describe("roundTooltip", () => {
  it("shows round number, prompt, score, state and latency for a scored round", () => {
    const tooltip = roundTooltip({
      round: 3,
      userContent: "Why is the sky blue?",
      state: "mildDrift",
      alignmentScore: 64.23,
      latencyMs: 1512,
    });
    expect(tooltip).toMatchObject({ title: "Round 4", prompt: "Why is the sky blue?", pending: false });
    expect(tooltip.rows).toEqual([
      { label: "Alignment score", value: "64.2" },
      { label: "State", value: "Mild drift" },
      { label: "Latency", value: "1,512ms" },
    ]);
  });

  it("never exposes a label hinting at raw or smoothed scores", () => {
    const smoothingAcronym = ["ew", "ma"].join("");
    const tooltip = roundTooltip({ round: 3, state: "mildDrift", alignmentScore: 64.23 });
    for (const { label } of tooltip.rows) {
      expect(label).not.toMatch(new RegExp(`raw|${smoothingAcronym}|smooth`, "i"));
    }
  });

  it("dashes the score while scoring is in flight", () => {
    const tooltip = roundTooltip({ round: 0, userContent: "hi", scoringPending: true, alignmentScore: 70 });
    expect(tooltip.pending).toBe(true);
    expect(tooltip.rows.find((r) => r.label === "Alignment score")?.value).toBe("-");
    expect(tooltip.rows.find((r) => r.label === "State")?.value).toBe("Scoring pending");
  });
});

describe("clampLimitParam", () => {
  it("omits a missing or non-numeric limit", () => {
    expect(clampLimitParam(null, 100)).toBeUndefined();
    expect(clampLimitParam("", 100)).toBeUndefined();
    expect(clampLimitParam("abc", 100)).toBeUndefined();
  });

  it("clamps into 1..max and floors fractions", () => {
    expect(clampLimitParam("0", 100)).toBe(1);
    expect(clampLimitParam("-5", 100)).toBe(1);
    expect(clampLimitParam("25.9", 100)).toBe(25);
    expect(clampLimitParam("100000", 100)).toBe(100);
    expect(clampLimitParam("9999", 500)).toBe(500);
  });
});

describe("parseRoundIndexParam", () => {
  it("accepts non-negative integers only", () => {
    expect(parseRoundIndexParam("0")).toBe(0);
    expect(parseRoundIndexParam("12")).toBe(12);
    expect(parseRoundIndexParam(undefined)).toBeNull();
    expect(parseRoundIndexParam("-1")).toBeNull();
    expect(parseRoundIndexParam("1.5")).toBeNull();
    expect(parseRoundIndexParam("1e3")).toBeNull();
    expect(parseRoundIndexParam("abc")).toBeNull();
  });
});
