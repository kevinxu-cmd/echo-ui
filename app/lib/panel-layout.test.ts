import { describe, expect, it } from "vitest";

import {
  applyVisibleOrder,
  clampPanelWidth,
  EMPTY_PANEL_LAYOUT,
  maxPanelWidth,
  PANEL_MIN_WIDTH_PX,
  parsePanelLayout,
  resolveSectionOrder,
  serializePanelLayout,
} from "./panel-layout";

describe("resolveSectionOrder", () => {
  const defaults = ["a", "b", "c", "d"];

  it("ships the default order to a reader who never rearranged", () => {
    expect(resolveSectionOrder(defaults, undefined)).toEqual(defaults);
    expect(resolveSectionOrder(defaults, [])).toEqual(defaults);
  });

  it("keeps the saved order and drops sections the panel no longer has", () => {
    expect(resolveSectionOrder(defaults, ["d", "gone", "c", "b", "a", "d"])).toEqual(["d", "c", "b", "a"]);
  });

  it("lands a new section straight after the one it follows in the defaults", () => {
    expect(resolveSectionOrder(defaults, ["c", "a", "b"])).toEqual(["c", "d", "a", "b"]);
    expect(resolveSectionOrder(defaults, ["d", "c", "b"])).toEqual(["a", "d", "c", "b"]);
  });
});

describe("applyVisibleOrder", () => {
  it("leaves hidden sections in their slots and deals the visible ones back in their new order", () => {
    expect(applyVisibleOrder(["a", "b", "c", "d"], ["d", "a", "c"])).toEqual(["d", "b", "a", "c"]);
  });
});

describe("parsePanelLayout", () => {
  it("round-trips what it serializes", () => {
    const layout = { panels: { overview: { order: ["b", "a"], collapsed: ["a"] } }, width: 480, sidebarWidth: 280, paletteWidth: 320 };
    expect(parsePanelLayout(serializePanelLayout(layout))).toEqual(layout);
  });

  it("treats garbage, another version or the wrong shapes as never arranged", () => {
    expect(parsePanelLayout(null)).toBe(EMPTY_PANEL_LAYOUT);
    expect(parsePanelLayout("{nope")).toBe(EMPTY_PANEL_LAYOUT);
    expect(parsePanelLayout(JSON.stringify({ v: 99, panels: {}, width: 400 }))).toBe(EMPTY_PANEL_LAYOUT);
    expect(
      parsePanelLayout(JSON.stringify({ v: 1, panels: { x: { order: "a", collapsed: [1, "b"] }, y: 3 }, width: "wide" })),
    ).toEqual({ panels: { x: { order: [], collapsed: ["b"] } }, width: null, sidebarWidth: null, paletteWidth: null });
  });
});

describe("maxPanelWidth", () => {
  it("caps at half the container when nothing marks a boundary", () => {
    expect(maxPanelWidth({ width: 1400, right: 1600 }, null)).toBe(700);
  });

  it("stops 8px short of the boundary when that is tighter than half", () => {
    // Switch centred at 900, 180 wide: its right edge is at 990.
    expect(maxPanelWidth({ width: 1400, right: 1600 }, { right: 990 })).toBe(602);
  });

  it("never goes below the 260px minimum", () => {
    expect(maxPanelWidth({ width: 300, right: 700 }, { right: 600 })).toBe(PANEL_MIN_WIDTH_PX);
  });
});

describe("clampPanelWidth", () => {
  it("holds a width between the 260px minimum and the max", () => {
    expect(clampPanelWidth(100, 600)).toBe(PANEL_MIN_WIDTH_PX);
    expect(clampPanelWidth(300, 600)).toBe(300);
    expect(clampPanelWidth(480.4, 600)).toBe(480);
    expect(clampPanelWidth(900, 600)).toBe(600);
  });
});
