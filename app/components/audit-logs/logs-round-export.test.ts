import { describe, expect, it } from "vitest";
import type { LogRoundDetail } from "~/lib/audit-logs.types";
import {
  ROUND_CSV_HEADERS,
  buildRoundCsv,
  buildRoundsCsv,
  splitTopicStreak,
} from "./logs-round-export";

describe("splitTopicStreak", () => {
  it("maps a positive streak to on-topic", () => {
    expect(splitTopicStreak(3)).toEqual({ onTopic: 3, offTopic: 0 });
  });

  it("maps a negative streak to off-topic", () => {
    expect(splitTopicStreak(-2)).toEqual({ onTopic: 0, offTopic: 2 });
  });

  it("maps zero to zero on both sides", () => {
    expect(splitTopicStreak(0)).toEqual({ onTopic: 0, offTopic: 0 });
  });

  it("returns null for missing or non-finite values", () => {
    expect(splitTopicStreak(null)).toBeNull();
    expect(splitTopicStreak(undefined)).toBeNull();
    expect(splitTopicStreak(Number.NaN)).toBeNull();
    expect(splitTopicStreak(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("buildRoundCsv", () => {
  const fullRound: LogRoundDetail = {
    round: 2,
    state: "mildDrift",
    alignmentScore: 64.2,
    latencyMs: 1234,
    inputTokens: 220,
    completionTokens: 87,
    topicStreak: -2,
  };

  function cells(csv: string): Record<string, string> {
    const [headerLine, rowLine] = csv.split("\n");
    const headers = headerLine!.split(",");
    const row = rowLine!.split(",");
    expect(row).toHaveLength(headers.length);
    return Object.fromEntries(headers.map((h, i) => [h, row[i]!]));
  }

  it("exports the smoothed value as alignmentScore, never naming the smoothing or a raw column", () => {
    const smoothingAcronym = ["ew", "ma"].join("");
    const row = cells(buildRoundCsv(fullRound));
    expect(row.alignmentScore).toBe("64.2");
    expect(row[smoothingAcronym]).toBeUndefined();
    for (const header of ROUND_CSV_HEADERS) {
      expect(header).not.toMatch(new RegExp(`raw|${smoothingAcronym}`, "i"));
    }
  });

  it("renders the full row with a 1-based round number and split streaks", () => {
    const row = cells(buildRoundCsv(fullRound));
    expect(row.round).toBe("3");
    expect(row.state).toBe("mildDrift");
    expect(row.latencyMs).toBe("1234");
    expect(row.inputTokens).toBe("220");
    expect(row.completionTokens).toBe("87");
    expect(row.onTopicStreak).toBe("0");
    expect(row.offTopicStreak).toBe("2");
  });

  it("leaves every missing value as an empty cell", () => {
    const row = cells(buildRoundCsv({ round: 0 }));
    expect(row.round).toBe("1");
    expect(row.alignmentScore).toBe("");
    expect(row.state).toBe("");
    expect(row.latencyMs).toBe("");
    expect(row.inputTokens).toBe("");
    expect(row.completionTokens).toBe("");
    expect(row.onTopicStreak).toBe("");
    expect(row.offTopicStreak).toBe("");
  });

  describe("buildRoundsCsv", () => {
    it("neutralises a prompt a spreadsheet would run as a formula", () => {
      const csv = buildRoundsCsv([{ round: 0, userContent: "=cmd()", state: "stable" }]);
      expect(csv.split("\n")[1]).toBe("1,stable,,,'=cmd(),");
    });

    it("emits the session export's columns, chronologically, quoting prompts and marking pending rounds", () => {
      const csv = buildRoundsCsv([
        { round: 2, userContent: "third, with comma", state: "severeDrift", alignmentScore: 31, latencyMs: 900, createdAt: "2026-07-01T10:02:00Z" },
        { round: 0, userContent: "first", state: "stable", alignmentScore: 91, latencyMs: 700, createdAt: "2026-07-01T10:00:00Z", assistantReply: "hi" },
        { round: 1, userContent: "second", scoringPending: true, latencyMs: 800, createdAt: "2026-07-01T10:01:00Z" },
      ]);
      expect(csv.split("\n")).toEqual([
        "round,state,alignmentScore,latencyMs,userPrompt,assistantReply",
        "1,stable,91,700,first,hi",
        "2,pending,,800,second,",
        '3,severeDrift,31,900,"third, with comma",',
      ]);
    });
  });
});
