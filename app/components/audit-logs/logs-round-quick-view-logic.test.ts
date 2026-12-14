import { describe, expect, it } from "vitest";
import {
  alignmentScoreMovement,
  isTextEntryTarget,
  roundNavTargets,
} from "./logs-round-quick-view-logic";

describe("alignmentScoreMovement", () => {
  const summaries = [
    { alignmentScore: 73.6 },
    { alignmentScore: 64.2 },
    { alignmentScore: undefined },
    { alignmentScore: 61.0 },
  ];

  it("pairs the previous round's score with the current one", () => {
    expect(alignmentScoreMovement(summaries, 1, 64.2)).toEqual({
      previous: 73.6,
      current: 64.2,
    });
  });

  it("prefers the explicitly passed current value (fresh detail over summary)", () => {
    expect(alignmentScoreMovement(summaries, 1, 63.9)).toEqual({
      previous: 73.6,
      current: 63.9,
    });
  });

  it("omits the line for the first round", () => {
    expect(alignmentScoreMovement(summaries, 0, 73.6)).toBeNull();
  });

  it("omits the line when the previous score is missing", () => {
    expect(alignmentScoreMovement(summaries, 3, 61.0)).toBeNull();
  });

  it("omits the line when the current score is missing", () => {
    expect(alignmentScoreMovement(summaries, 1, undefined)).toBeNull();
    expect(alignmentScoreMovement(summaries, 1, null)).toBeNull();
  });

  it("omits the line for an out-of-range index", () => {
    expect(alignmentScoreMovement(summaries, 4, 60)).toBeNull();
    expect(alignmentScoreMovement(summaries, -1, 60)).toBeNull();
  });
});

describe("roundNavTargets", () => {
  it("offers both directions from the middle", () => {
    expect(roundNavTargets(3, 14)).toEqual({ previous: 2, next: 4 });
  });

  it("disables prev at the first round and next at the last", () => {
    expect(roundNavTargets(0, 14)).toEqual({ previous: null, next: 1 });
    expect(roundNavTargets(13, 14)).toEqual({ previous: 12, next: null });
  });

  it("offers nothing for a single-round session or an out-of-range index", () => {
    expect(roundNavTargets(0, 1)).toEqual({ previous: null, next: null });
    expect(roundNavTargets(5, 3)).toEqual({ previous: null, next: null });
    expect(roundNavTargets(-1, 3)).toEqual({ previous: null, next: null });
  });
});

describe("isTextEntryTarget", () => {
  it("guards inputs and textareas", () => {
    expect(isTextEntryTarget(document.createElement("input"))).toBe(true);
    expect(isTextEntryTarget(document.createElement("textarea"))).toBe(true);
  });

  it("guards contenteditable elements", () => {
    const div = document.createElement("div");
    div.setAttribute("contenteditable", "true");
    expect(isTextEntryTarget(div)).toBe(true);
    const bare = document.createElement("div");
    bare.setAttribute("contenteditable", "");
    expect(isTextEntryTarget(bare)).toBe(true);
    const plain = document.createElement("div");
    plain.setAttribute("contenteditable", "plaintext-only");
    expect(isTextEntryTarget(plain)).toBe(true);
  });

  it("lets everything else through", () => {
    expect(isTextEntryTarget(document.createElement("button"))).toBe(false);
    expect(isTextEntryTarget(document.createElement("div"))).toBe(false);
    const off = document.createElement("div");
    off.setAttribute("contenteditable", "false");
    expect(isTextEntryTarget(off)).toBe(false);
    expect(isTextEntryTarget(null)).toBe(false);
  });
});
