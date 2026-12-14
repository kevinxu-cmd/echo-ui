import { describe, expect, it } from "vitest";
import { selectionState, toggleAll, toggleKey } from "./table-selection";

describe("selection", () => {
  it("toggleKey adds and removes", () => {
    const a = toggleKey(new Set(), "x");
    expect([...a]).toEqual(["x"]);
    expect([...toggleKey(a, "x")]).toEqual([]);
  });
  it("toggleAll selects all visible keys, then clears them", () => {
    const all = toggleAll(new Set(["other"]), ["a", "b"]);
    expect(all.has("a") && all.has("b") && all.has("other")).toBe(true);
    const cleared = toggleAll(all, ["a", "b"]);
    expect(cleared.has("a")).toBe(false);
    expect(cleared.has("other")).toBe(true);
  });
  it("selectionState reports none / some / all over visible keys", () => {
    expect(selectionState(new Set(), ["a"])).toBe("none");
    expect(selectionState(new Set(["a"]), ["a", "b"])).toBe("some");
    expect(selectionState(new Set(["a", "b"]), ["a", "b"])).toBe("all");
    expect(selectionState(new Set(), [])).toBe("none");
  });
});
