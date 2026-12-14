import { describe, expect, it } from "vitest";
import { reflowPromptText } from "~/utils/prompt-format";

describe("reflowPromptText", () => {
  it("joins hard-wrapped lines within a paragraph into one line", () => {
    const wrapped = "You are a senior legal professional. You adapt your expertise\nto any legal context across any jurisdiction.";
    expect(reflowPromptText(wrapped)).toBe(
      "You are a senior legal professional. You adapt your expertise to any legal context across any jurisdiction.",
    );
  });

  it("strips leading indentation left by wrapped source text", () => {
    const wrapped = "You reason using the IRAC framework. Before\n  advising on any question, you identify the issue.";
    expect(reflowPromptText(wrapped)).toBe(
      "You reason using the IRAC framework. Before advising on any question, you identify the issue.",
    );
  });

  it("keeps blank-line paragraph breaks and collapses repeated blank lines", () => {
    const input = "First paragraph line one\nline two.\n\n\nSecond paragraph.";
    expect(reflowPromptText(input)).toBe("First paragraph line one line two.\n\nSecond paragraph.");
  });

  it("keeps a standalone heading line on its own paragraph", () => {
    const input = "Intro sentence one.\nsentence two.\n\nHOW YOU THINK\n\nBody sentence one.\nsentence two.";
    expect(reflowPromptText(input)).toBe(
      "Intro sentence one. sentence two.\n\nHOW YOU THINK\n\nBody sentence one. sentence two.",
    );
  });

  it("preserves list items instead of merging them into a paragraph", () => {
    const input = "Follow these rules:\n- Be concise\n- Be accurate\n1. First step\n2. Second step";
    expect(reflowPromptText(input)).toBe(
      "Follow these rules:\n- Be concise\n- Be accurate\n1. First step\n2. Second step",
    );
  });

  it("normalizes CRLF and collapses runs of inner whitespace", () => {
    const input = "Line one\r\nwraps here   with    gaps.";
    expect(reflowPromptText(input)).toBe("Line one wraps here with gaps.");
  });

  it("trims leading and trailing blank lines", () => {
    const input = "\n\nOnly paragraph.\n\n";
    expect(reflowPromptText(input)).toBe("Only paragraph.");
  });
});
