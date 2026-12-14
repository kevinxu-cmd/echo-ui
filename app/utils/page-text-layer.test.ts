import { describe, expect, it } from "vitest";
import { placeTextLayer } from "./page-text-layer";

describe("placeTextLayer", () => {
  it("stretches each word to the next word on its line and breaks between lines", () => {
    const placed = placeTextLayer(
      {
        width: 200,
        height: 100,
        words: [
          { text: "Hello", x0: 20, y0: 10, x1: 50, y1: 20 },
          { text: "world", x0: 60, y0: 10, x1: 90, y1: 20 },
          { text: "Next", x0: 20, y0: 30, x1: 40, y1: 40 },
        ],
      },
      (text) => text.length * 0.5,
    );

    expect(placed.map((word) => word.text)).toEqual(["Hello ", "world", "Next"]);
    expect(placed.map((word) => word.breakAfter)).toEqual([false, true, false]);
    expect(placed[0]).toMatchObject({ left: "10%", top: "10%", fontSize: "10cqh" });
    expect(placed[0].scaleX).toBeCloseTo(40 / (6 * 0.5 * 10));
    expect(placed[1].scaleX).toBeCloseTo(30 / (5 * 0.5 * 10));
  });
});
