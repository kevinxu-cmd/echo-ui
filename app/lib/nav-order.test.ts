import { describe, expect, it } from "vitest";

import {
  moveNavGroup,
  moveNavRow,
  parseNavLayout,
  reconcileNavLayout,
  sameNavLayout,
  serializeNavLayout,
  type NavLayout,
} from "./nav-order";
import { nearestSlotIndex } from "./use-nav-reorder";

/** The order the sidebar ships, in the shape the store saves. */
const DEFAULTS: NavLayout = [
  { key: "build", items: ["Agents", "Workflows"] },
  { key: "observability", items: ["Audit Logs"] },
  { key: "sources", items: ["Dataroom", "Connections"] },
];

/** Compact rendering of a layout, so a failure reads as an arrangement. */
function shape(layout: NavLayout): string[] {
  return layout.map((group) => `${group.key}:${group.items.join(",")}`);
}

describe("moveNavGroup", () => {
  it.each([
    [0, 2, ["observability:Audit Logs", "build:Agents,Workflows", "sources:Dataroom,Connections"]],
    [2, 0, ["sources:Dataroom,Connections", "build:Agents,Workflows", "observability:Audit Logs"]],
    [0, 3, ["observability:Audit Logs", "sources:Dataroom,Connections", "build:Agents,Workflows"]],
  ])("moves group %i to insertion point %i", (from, to, expected) => {
    expect(shape(moveNavGroup(DEFAULTS, from, to))).toEqual(expected);
  });

  it.each([
    [1, 1],
    [1, 2],
    [-1, 0],
    [9, 0],
  ])("returns the same layout for a no-op or missing group (%i → %i)", (from, to) => {
    expect(moveNavGroup(DEFAULTS, from, to)).toBe(DEFAULTS);
  });
});

describe("moveNavRow", () => {
  it("reorders a row inside its own group", () => {
    const next = moveNavRow(DEFAULTS, { groupKey: "build", index: 1 }, { groupKey: "build", index: 0 });
    expect(shape(next)[0]).toBe("build:Workflows,Agents");
  });

  it("moves a row into another group", () => {
    const next = moveNavRow(
      DEFAULTS,
      { groupKey: "sources", index: 0 },
      { groupKey: "build", index: 0 },
    );
    expect(shape(next)).toEqual([
      "build:Dataroom,Agents,Workflows",
      "observability:Audit Logs",
      "sources:Connections",
    ]);
  });

  it("empties a group rather than refusing its last row", () => {
    const next = moveNavRow(
      DEFAULTS,
      { groupKey: "observability", index: 0 },
      { groupKey: "build", index: 2 },
    );
    expect(shape(next)).toEqual([
      "build:Agents,Workflows,Audit Logs",
      "observability:",
      "sources:Dataroom,Connections",
    ]);
  });

  it("refills an emptied group", () => {
    const emptied = moveNavRow(
      DEFAULTS,
      { groupKey: "observability", index: 0 },
      { groupKey: "build", index: 2 },
    );
    const refilled = moveNavRow(
      emptied,
      { groupKey: "build", index: 2 },
      { groupKey: "observability", index: 0 },
    );
    expect(shape(refilled)).toEqual(shape(DEFAULTS));
  });

  it.each([
    [{ groupKey: "build", index: 0 }, { groupKey: "build", index: 0 }],
    [{ groupKey: "build", index: 0 }, { groupKey: "build", index: 1 }],
    [{ groupKey: "nope", index: 0 }, { groupKey: "build", index: 0 }],
    [{ groupKey: "build", index: 7 }, { groupKey: "sources", index: 0 }],
  ])("returns the same layout for a no-op or missing row (%j → %j)", (from, to) => {
    expect(moveNavRow(DEFAULTS, from, to)).toBe(DEFAULTS);
  });
});

describe("reconcileNavLayout", () => {
  it("returns the shipped order for a reader who has never rearranged anything", () => {
    expect(reconcileNavLayout(DEFAULTS, null)).toBe(DEFAULTS);
  });

  it("keeps the reader's order", () => {
    const saved: NavLayout = [
      { key: "sources", items: ["Connections", "Dataroom"] },
      { key: "build", items: ["Workflows", "Agents"] },
      { key: "observability", items: ["Audit Logs"] },
    ];
    expect(shape(reconcileNavLayout(DEFAULTS, saved))).toEqual(shape(saved));
  });

  /**
   * The three ways a saved arrangement goes stale, and what each has to do
   * rather than hide a destination or strand one at the bottom.
   */
  it("drops a destination the app no longer ships", () => {
    const saved: NavLayout = [
      { key: "build", items: ["Agents", "Retired Thing", "Workflows"] },
      { key: "retired", items: ["Gone"] },
      { key: "observability", items: ["Audit Logs"] },
      { key: "sources", items: ["Dataroom", "Connections"] },
    ];
    expect(shape(reconcileNavLayout(DEFAULTS, saved))).toEqual(shape(DEFAULTS));
  });

  it("puts a newly shipped row at its designed slot inside its own group", () => {
    const saved: NavLayout = [
      { key: "build", items: ["Workflows"] },
      { key: "observability", items: ["Audit Logs"] },
      { key: "sources", items: ["Dataroom", "Connections"] },
    ];
    // Agents ships at slot 0 of build, so that is where it appears - not
    // appended after the row the reader kept.
    expect(shape(reconcileNavLayout(DEFAULTS, saved))[0]).toBe("build:Agents,Workflows");
  });

  it("puts a newly shipped group next to the group it ships after", () => {
    const saved: NavLayout = [
      { key: "sources", items: ["Dataroom", "Connections"] },
      { key: "build", items: ["Agents", "Workflows"] },
    ];
    // observability ships after build, and build is where the reader put it, so
    // observability lands behind it rather than at the top of the rail.
    expect(shape(reconcileNavLayout(DEFAULTS, saved))).toEqual([
      "sources:Dataroom,Connections",
      "build:Agents,Workflows",
      "observability:Audit Logs",
    ]);
  });

  it("keeps a group the reader emptied, so it can be filled again", () => {
    const saved: NavLayout = [
      { key: "build", items: ["Agents", "Workflows", "Audit Logs"] },
      { key: "observability", items: [] },
      { key: "sources", items: ["Dataroom", "Connections"] },
    ];
    expect(shape(reconcileNavLayout(DEFAULTS, saved))).toEqual(shape(saved));
  });

  it("keeps only the first copy of a hand-duplicated row", () => {
    const saved: NavLayout = [
      { key: "build", items: ["Agents", "Workflows"] },
      { key: "observability", items: ["Audit Logs", "Agents"] },
      { key: "sources", items: ["Dataroom", "Connections"] },
    ];
    expect(shape(reconcileNavLayout(DEFAULTS, saved))).toEqual(shape(DEFAULTS));
  });
});

describe("sameNavLayout", () => {
  it("separates an arrangement from the order it was built on", () => {
    expect(sameNavLayout(DEFAULTS, DEFAULTS.map((g) => ({ ...g })))).toBe(true);
    expect(sameNavLayout(DEFAULTS, moveNavGroup(DEFAULTS, 0, 2))).toBe(false);
    expect(sameNavLayout(DEFAULTS, DEFAULTS.slice(1))).toBe(false);
  });
});

describe("nav order storage", () => {
  it("round-trips an arrangement", () => {
    const arranged = moveNavGroup(DEFAULTS, 3, 0);
    expect(shape(parseNavLayout(serializeNavLayout(arranged))!)).toEqual(shape(arranged));
  });

  /**
   * This is browser storage: the value can be anything, including something a
   * previous version wrote. Every unreadable answer has to be "no saved order",
   * which reconciles to the shipped defaults rather than to an empty rail.
   */
  it.each([
    ["nothing", null],
    ["an empty string", ""],
    ["not JSON", "{oh no"],
    ["not an object", "42"],
    ["a version this build cannot read", JSON.stringify({ v: 99, groups: [] })],
    ["no groups", JSON.stringify({ v: 1 })],
    ["a group without a key", JSON.stringify({ v: 1, groups: [{ items: [] }] })],
    ["items that are not strings", JSON.stringify({ v: 1, groups: [{ key: "b", items: [3] }] })],
  ])("reads %s as no saved order", (_case, raw) => {
    expect(parseNavLayout(raw)).toBeNull();
  });
});

describe("nearestSlotIndex", () => {
  const SLOTS = [{ y: 0 }, { y: 34 }, { y: 68 }, { y: 102 }];

  it.each([
    ["holds still before clearing the neighbour", 0, 10, 0],
    ["takes the next slot down once over it", 0, 34, 2],
    ["takes the slot after that", 0, 68, 3],
    ["moves up symmetrically", 68, 34, 1],
    ["moves up to the top", 68, 0, 0],
    ["clamps above the list", 0, -500, 0],
    ["clamps below the list", 0, 500, 3],
  ])("%s", (_case, originY, pointerY, expected) => {
    expect(nearestSlotIndex(SLOTS, originY, 34, pointerY)).toBe(expected);
  });
});
