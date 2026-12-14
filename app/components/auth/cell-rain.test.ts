import { describe, expect, it } from "vitest";

import { boxBlur } from "./cell-rain";

describe("boxBlur", () => {
  // A 5x5 grid with one lit texel in the middle.
  const impulse = () => {
    const grid = new Float32Array(25);
    grid[12] = 90;
    return grid;
  };

  it("spreads a lit texel evenly along a row only", () => {
    const out = boxBlur(impulse(), 5, 1, 1);
    expect(Array.from(out.slice(10, 15))).toEqual([0, 30, 30, 30, 0]);
    expect(out[7]).toBe(0);
  });

  it("spreads along a column when the step is the row width", () => {
    const out = boxBlur(impulse(), 5, 5, 1);
    expect([out[7], out[12], out[17]]).toEqual([30, 30, 30]);
    expect(out[11]).toBe(0);
  });

  it("clamps at the edges instead of fading them to black", () => {
    const full = new Float32Array(25).fill(200);
    expect(Array.from(boxBlur(full, 5, 1, 2))).toEqual(Array.from(full));
  });
});
