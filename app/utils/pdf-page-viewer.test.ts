import { describe, expect, it } from "vitest";
import { pageAtOffset, renderScale } from "./pdf-page-viewer";

describe("renderScale", () => {
  it("renders at the device pixel ratio times zoom, rounded up and capped at 3", () => {
    expect(renderScale(1, 1)).toBe(1);
    expect(renderScale(2, 1)).toBe(2);
    expect(renderScale(1, 1.2)).toBe(2);
    expect(renderScale(2, 1.1)).toBe(3);
    expect(renderScale(3, 2.5)).toBe(3);
    expect(renderScale(1, 0.5)).toBe(1);
    expect(renderScale(0, 1)).toBe(1);
  });
});

describe("pageAtOffset", () => {
  it("reports the last page whose top is above the reading line", () => {
    const tops = [0, 1000, 2000, Number.POSITIVE_INFINITY];
    expect(pageAtOffset(tops, 0)).toBe(1);
    expect(pageAtOffset(tops, 999)).toBe(1);
    expect(pageAtOffset(tops, 1000)).toBe(2);
    expect(pageAtOffset(tops, 50_000)).toBe(3);
  });
});
