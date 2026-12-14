import { describe, expect, it } from "vitest";
import {
  ECHO_GOLDEN_ANSWER_START,
  ECHO_GOLDEN_CASE_START,
  ECHO_GOLDEN_QUESTION_END,
  ECHO_GOLDEN_QUESTION_START,
  formatGoldenCaseMarkers,
  formatGoldenCasesForClipboard,
  importGoldenCasesFromMarkerText,
  parseEchoGoldenCases,
} from "~/utils/golden-cases";

describe("parseEchoGoldenCases", () => {
  it("returns empty when no markers are present", () => {
    expect(parseEchoGoldenCases("Suggest three evaluation prompts.")).toEqual([]);
  });

  it("parses a complete case block", () => {
    const content = formatGoldenCaseMarkers(
      "What is our refund policy for annual plans?",
      "Annual plans are refundable within 30 days of purchase.",
    );
    expect(parseEchoGoldenCases(content)).toEqual([
      {
        question: "What is our refund policy for annual plans?",
        answer: "Annual plans are refundable within 30 days of purchase.",
        isComplete: true,
      },
    ]);
  });

  it("parses multiple case blocks", () => {
    const content = [
      formatGoldenCaseMarkers("Q1", "A1"),
      formatGoldenCaseMarkers("Q2", "A2"),
    ].join("\n\n");
    const parsed = parseEchoGoldenCases(content);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.question).toBe("Q1");
    expect(parsed[1]?.answer).toBe("A2");
  });

  it("supports question-only blocks during streaming", () => {
    const content = [
      ECHO_GOLDEN_CASE_START,
      ECHO_GOLDEN_QUESTION_START,
      "Draft question",
      ECHO_GOLDEN_QUESTION_END,
      ECHO_GOLDEN_ANSWER_START,
      "Partial answer",
    ].join("\n");
    const parsed = parseEchoGoldenCases(content);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]?.question).toBe("Draft question");
    expect(parsed[0]?.isComplete).toBe(false);
  });
});

describe("importGoldenCasesFromMarkerText", () => {
  it("round-trips marker clipboard text into UI cases", () => {
    const text = formatGoldenCasesForClipboard([
      { question: "Hello?", answer: "Hi there.", isComplete: true },
    ]);
    const imported = importGoldenCasesFromMarkerText(text);
    expect(imported).toHaveLength(1);
    expect(imported[0]?.prompt).toBe("Hello?");
    expect(imported[0]?.referenceAnswer).toBe("Hi there.");
    expect(imported[0]?.needsReference).toBe(false);
  });
});
