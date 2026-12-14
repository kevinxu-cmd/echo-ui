import { describe, expect, it } from "vitest";
import {
  defaultRoundsSortDir,
  isRoundsSortKey,
  sortRounds,
  type RoundsSort,
  type SortableRound,
} from "./audit-logs-rounds-sort";

const ROUNDS: SortableRound[] = [
  {
    round: 0,
    userContent: "banana bread recipe",
    state: "mildDrift",
    alignmentScore: 62,
    latencyMs: 900,
    createdAt: "2026-07-01T10:00:00Z",
  },
  {
    round: 1,
    userContent: "Apple pie, please",
    state: "stable",
    alignmentScore: 80,
    latencyMs: 400,
    createdAt: "2026-07-01T10:01:00Z",
  },
  {
    round: 2,
    userContent: "cherry cobbler",
    state: "assistantRefusal",
    alignmentScore: 70,
    latencyMs: 1200,
    createdAt: "2026-07-01T10:02:00Z",
  },
  {
    round: 3,
    userContent: "apple pie, PLEASE",
    scoringPending: true,
    latencyMs: 700,
    createdAt: "2026-07-01T10:03:00Z",
  },
  {
    round: 4,
    userContent: "durian shake",
    state: "severeDrift",
    alignmentScore: 30,
    createdAt: null,
  },
];

describe("rounds sort keys", () => {
  it("defaults text columns ascending and numeric/date columns descending", () => {
    expect(["prompt", "state"].map((k) => defaultRoundsSortDir(k as RoundsSort["key"]))).toEqual(["asc", "asc"]);
    expect(
      ["round", "alignmentScore", "latencyMs", "createdAt"].map((k) => defaultRoundsSortDir(k as RoundsSort["key"])),
    ).toEqual(["desc", "desc", "desc", "desc"]);
  });

  it.each(["started", "", "toString", "constructor"])("rejects %j", (key) => {
    expect(isRoundsSortKey(key)).toBe(false);
  });
});

describe("sortRounds", () => {
  it.each([
    ["round", "desc", [4, 3, 2, 1, 0]],
    ["prompt", "asc", [1, 3, 0, 2, 4]],
    ["prompt", "desc", [4, 2, 0, 1, 3]],
    ["state", "asc", [1, 0, 4, 2, 3]],
    ["state", "desc", [2, 4, 0, 1, 3]],
    ["alignmentScore", "desc", [1, 2, 0, 4, 3]],
    ["alignmentScore", "asc", [4, 0, 2, 1, 3]],
    ["latencyMs", "desc", [2, 0, 3, 1, 4]],
    ["latencyMs", "asc", [1, 3, 0, 2, 4]],
    ["createdAt", "asc", [0, 1, 2, 3, 4]],
    ["createdAt", "desc", [3, 2, 1, 0, 4]],
  ] as [RoundsSort["key"], RoundsSort["dir"], number[]][])("%s %s", (key, dir, expected) => {
    const input = [...ROUNDS];
    expect(sortRounds(input, { key, dir }).map((r) => r.round)).toEqual(expected);
    expect(input.map((r) => r.round)).toEqual([0, 1, 2, 3, 4]);
  });

  it("treats unparseable timestamps as missing and missing prompts as the placeholder", () => {
    const byTime: SortableRound[] = [
      { round: 0, createdAt: "not-a-date" },
      { round: 1, createdAt: "2026-07-01T10:00:00Z" },
    ];
    expect(sortRounds(byTime, { key: "createdAt", dir: "desc" }).map((r) => r.round)).toEqual([1, 0]);
    const byPrompt: SortableRound[] = [
      { round: 0, userContent: "zebra" },
      { round: 1, type: "probe" },
    ];
    expect(sortRounds(byPrompt, { key: "prompt", dir: "asc" }).map((r) => r.round)).toEqual([1, 0]);
  });

  it("breaks ties by round number ascending regardless of direction", () => {
    const rounds: SortableRound[] = [
      { round: 2, latencyMs: 500 },
      { round: 0, latencyMs: 500 },
      { round: 1, latencyMs: 500 },
    ];
    for (const dir of ["asc", "desc"] as const) {
      expect(sortRounds(rounds, { key: "latencyMs", dir }).map((r) => r.round)).toEqual([0, 1, 2]);
    }
  });
});
