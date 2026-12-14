import { describe, expect, it } from "vitest";

import { TOAST_GAP, TOAST_LIFT, TOAST_SCALE_STEP, VISIBLE_TOASTS, toastGeometry } from "./toast-stack";

const collapsed = (index: number, frontHeight = 64) =>
  toastGeometry({ index, total: 4, expanded: false, frontHeight, heightsBefore: 0 });

describe("toastGeometry", () => {
  it("leaves the front toast at rest and lifts, shrinks and clamps each collapsed toast behind it", () => {
    expect(collapsed(0)).toMatchObject({ translateY: 0, scale: 1, height: null });
    expect(collapsed(2, 90).translateY).toBe(-TOAST_LIFT * 2);
    expect(collapsed(2, 90).scale).toBeCloseTo(1 - TOAST_SCALE_STEP * 2);
    expect(collapsed(2, 90).height).toBe(90);
  });

  it("offsets expanded toasts by real heights plus a gap, at full scale", () => {
    const third = toastGeometry({ index: 2, total: 4, expanded: true, frontHeight: 64, heightsBefore: 128 });
    expect(third).toMatchObject({ translateY: -(128 + TOAST_GAP * 2), scale: 1, height: null });
  });

  it("hides and disables toasts past the visible depth", () => {
    expect(collapsed(VISIBLE_TOASTS - 1)).toMatchObject({ opacity: 1, interactive: true });
    expect(collapsed(VISIBLE_TOASTS)).toMatchObject({ opacity: 0, interactive: false });
  });
});
