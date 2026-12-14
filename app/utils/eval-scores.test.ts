import { describe, expect, it } from "vitest";
import type { GoldenCase } from "~/utils/golden-cases";
import {
  computeGoldenSuiteScore,
  computeOverallEvalScore,
  hasOverallEvalScore,
} from "~/utils/eval-scores";

describe("computeGoldenSuiteScore", () => {
  it("averages per-case dimensions then across cases", () => {
    const cases: GoldenCase[] = [
      {
        id: "a",
        prompt: "Q1",
        referenceAnswer: "A1",
        result: { agentResponse: "r1", coherence: 80, relevance: 60 },
      },
      {
        id: "b",
        prompt: "Q2",
        referenceAnswer: "A2",
        result: { agentResponse: "r2", coherence: 100 },
      },
    ];

    expect(computeGoldenSuiteScore(cases)).toBe(85);
  });
});

describe("computeOverallEvalScore", () => {
  it("returns prompt composite when only prompt scores exist", () => {
    expect(
      computeOverallEvalScore(
        { clarityAndStructure: 80, linguisticQuality: 80, fairness: 80 },
        [],
      ),
    ).toBe(80);
  });

  it("returns golden suite score when only golden cases are scored", () => {
    const cases: GoldenCase[] = [
      {
        id: "a",
        prompt: "Q",
        referenceAnswer: "A",
        result: { agentResponse: "r", alignment: 90 },
      },
    ];

    expect(computeOverallEvalScore(null, cases)).toBe(90);
  });

  it("averages prompt and golden scores when both exist", () => {
    const cases: GoldenCase[] = [
      {
        id: "a",
        prompt: "Q",
        referenceAnswer: "A",
        result: { agentResponse: "r", alignment: 60 },
      },
    ];

    expect(
      computeOverallEvalScore(
        { clarityAndStructure: 80, linguisticQuality: 80, fairness: 80 },
        cases,
      ),
    ).toBe(70);
  });
});

describe("hasOverallEvalScore", () => {
  it("is true when either source has scores", () => {
    expect(hasOverallEvalScore(null, [])).toBe(false);
    expect(
      hasOverallEvalScore({ clarityAndStructure: 50, linguisticQuality: 0, fairness: 0 }, []),
    ).toBe(true);
    expect(
      hasOverallEvalScore(null, [
        {
          id: "a",
          prompt: "Q",
          referenceAnswer: "A",
          result: { agentResponse: "r", clarity: 70 },
        },
      ]),
    ).toBe(true);
  });
});
