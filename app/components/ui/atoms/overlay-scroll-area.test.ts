import { describe, expect, it } from "vitest";

import { overlayScrollThumb } from "./overlay-scroll-area";

describe("overlayScrollThumb", () => {
  it("returns null when the content fits", () => {
    expect(overlayScrollThumb(0, 400, 400)).toBeNull();
    expect(overlayScrollThumb(0, 401, 400)).toBeNull();
  });

  it("sizes the thumb to the visible share of a track inset 2px at each end", () => {
    // 400 of 800 visible on a 396px track -> half of it.
    expect(overlayScrollThumb(0, 800, 400)).toEqual({ size: 198, offset: 2, scrollPerPx: 400 / 198 });
  });

  it("travels from the top inset to the bottom inset", () => {
    expect(overlayScrollThumb(400, 800, 400)?.offset).toBe(2 + 198);
    expect(overlayScrollThumb(200, 800, 400)?.offset).toBe(2 + 99);
  });

  it("clamps overscroll to the track", () => {
    expect(overlayScrollThumb(-50, 800, 400)?.offset).toBe(2);
    expect(overlayScrollThumb(900, 800, 400)?.offset).toBe(200);
  });

  it("never shrinks below 24px on very long content", () => {
    const thumb = overlayScrollThumb(0, 100_000, 400);
    expect(thumb?.size).toBe(24);
    expect(thumb?.scrollPerPx).toBeCloseTo((100_000 - 400) / (396 - 24));
  });
});
