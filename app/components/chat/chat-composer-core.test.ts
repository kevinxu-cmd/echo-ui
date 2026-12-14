import { describe, expect, it } from "vitest";

import { shouldReportCaret, type CaretReport } from "./chat-composer-core";

function reportsFor(burst: CaretReport[], start: CaretReport | null): number {
  let last = start;
  let reports = 0;
  for (const next of burst) {
    if (shouldReportCaret(last, next)) {
      reports += 1;
      last = next;
    }
  }
  return reports;
}

const typed = (word: string): CaretReport[] =>
  word.split("").flatMap((_, i) => {
    const state = { value: word.slice(0, i + 1), caret: i + 1 };
    return [state, { ...state }, { ...state }];
  });

describe("shouldReportCaret", () => {
  it.each<[string, CaretReport | null, CaretReport, boolean]>([
    ["first caret ever", null, { value: "", caret: 0 }, true],
    ["nothing moved", { value: "hello", caret: 5 }, { value: "hello", caret: 5 }, false],
    ["caret moved, text unchanged", { value: "hi @Notes", caret: 9 }, { value: "hi @Notes", caret: 2 }, true],
    ["text changed, caret unchanged", { value: "cat", caret: 3 }, { value: "dog", caret: 3 }, true],
    ["draft cleared", { value: "hi", caret: 2 }, { value: "", caret: 0 }, true],
  ])("%s", (_name, last, next, expected) => {
    expect(shouldReportCaret(last, next)).toBe(expected);
  });

  it.each<[string, CaretReport[], CaretReport, number]>([
    ["one keystroke across change/select/keyUp", Array(3).fill({ value: "a", caret: 1 }), { value: "", caret: 0 }, 1],
    ["one arrow press across keyUp/select", Array(2).fill({ value: "hello", caret: 4 }), { value: "hello", caret: 5 }, 1],
    ["a typed word", typed("hello"), { value: "", caret: 0 }, 5],
  ])("reports %s once per real change", (_name, burst, start, expected) => {
    expect(reportsFor(burst, start)).toBe(expected);
  });
});
