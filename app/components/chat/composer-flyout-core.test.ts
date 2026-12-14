import { describe, expect, it } from "vitest";

import {
  MAX_PANEL_HEIGHT,
  MIN_PANEL_HEIGHT,
  placeAbove,
  VIEWPORT_MARGIN,
} from "./composer-flyout-core";

/**
 * The numbers here are measured, not invented: a 1200x{h} Brave window on
 * `/deployments/<id>` with 20 lines typed into the composer puts the card's top
 * at 282 (h=900), 82 (h=700) and 57 (h=600 and below), with a card 542px tall.
 */
const CARD_LEFT = 614;
const INSET = 21;
const WIDTH = 320;

const place = (top: number, viewportHeight: number) =>
  placeAbove({
    rect: { top, left: CARD_LEFT },
    viewportWidth: 1200,
    viewportHeight,
    width: WIDTH,
    insetLeft: INSET,
  });

describe("placeAbove", () => {
  it("uses the room above the anchor when there is plenty of it", () => {
    const p = place(500, 900);
    expect(p.maxHeight).toBe(MAX_PANEL_HEIGHT);
    // Bottom edge sits exactly on the anchor's top edge.
    expect(p.bottom).toBe(900 - 500);
  });

  it("clamps to the room above once that is under the design cap", () => {
    // 282px of anchor top leaves 274 above it, less than the 360 cap.
    const p = place(282, 900);
    expect(p.maxHeight).toBe(282 - VIEWPORT_MARGIN);
    expect(p.bottom).toBe(900 - 282);
  });

  it("keeps a usable list when a tall draft leaves almost no room above", () => {
    // Measured repro: 600px window, card top 57 -> 49px of room. The old math
    // returned maxHeight 49, which rendered as a 39px one-row popover.
    const p = place(57, 600);
    expect(p.maxHeight).toBe(MIN_PANEL_HEIGHT);
    // Overlays the top of the card rather than sitting on its top edge.
    expect(p.bottom).toBe(600 - (MIN_PANEL_HEIGHT + VIEWPORT_MARGIN));
    // Top edge lands on the viewport margin, fully on screen.
    expect(600 - p.bottom - p.maxHeight).toBe(VIEWPORT_MARGIN);
  });

  it("stays on screen in a window shorter than the minimum panel", () => {
    const p = place(20, 120);
    expect(p.maxHeight).toBe(120 - 2 * VIEWPORT_MARGIN);
    expect(120 - p.bottom - p.maxHeight).toBe(VIEWPORT_MARGIN);
    expect(p.bottom).toBeGreaterThanOrEqual(0);
  });

  it("never returns a panel taller than the viewport allows", () => {
    for (const h of [120, 300, 460, 520, 600, 700, 900, 1400]) {
      for (const top of [0, 20, 57, 82, 282, 500, 900]) {
        const p = place(Math.min(top, h), h);
        expect(p.maxHeight).toBeLessThanOrEqual(MAX_PANEL_HEIGHT);
        expect(p.maxHeight).toBeLessThanOrEqual(h - 2 * VIEWPORT_MARGIN);
        // Fully on screen: top edge at or below the margin, bottom edge on screen.
        expect(h - p.bottom - p.maxHeight).toBeGreaterThanOrEqual(VIEWPORT_MARGIN - 0.001);
        expect(p.bottom).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("lines the panel up with the text inside the anchor and clears the right edge", () => {
    expect(place(500, 900).left).toBe(CARD_LEFT + INSET);
    const far = placeAbove({
      rect: { top: 500, left: 1100 },
      viewportWidth: 1200,
      viewportHeight: 900,
      width: WIDTH,
      insetLeft: INSET,
    });
    expect(far.left).toBe(1200 - VIEWPORT_MARGIN - WIDTH);
  });

  it("lifts the panel off the anchor by the gap, and counts it against the room above", () => {
    const flush = place(500, 900);
    const lifted = placeAbove({
      rect: { top: 500, left: CARD_LEFT },
      viewportWidth: 1200,
      viewportHeight: 900,
      width: WIDTH,
      insetLeft: INSET,
      gap: 6,
    });
    expect(lifted.bottom).toBe(flush.bottom + 6);
    // Squeezed against the viewport top, the gap is taken from the panel's
    // height rather than pushing it off screen.
    const tight = placeAbove({
      rect: { top: 300, left: 0 },
      viewportWidth: 1200,
      viewportHeight: 900,
      width: WIDTH,
      insetLeft: 0,
      gap: 6,
    });
    expect(tight.maxHeight).toBe(300 - 6 - VIEWPORT_MARGIN);
    expect(900 - tight.bottom - tight.maxHeight).toBe(VIEWPORT_MARGIN);
  });

  it("shrinks the panel to fit a narrow viewport", () => {
    const p = placeAbove({
      rect: { top: 500, left: 0 },
      viewportWidth: 200,
      viewportHeight: 900,
      width: WIDTH,
      insetLeft: 0,
    });
    expect(p.width).toBe(200 - 2 * VIEWPORT_MARGIN);
    expect(p.minWidth).toBe(p.width);
  });
});
