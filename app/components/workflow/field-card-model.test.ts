import { describe, expect, it } from "vitest";
import { FIELD_HEIGHT_MAX, FIELD_HEIGHT_MIN, clampFieldHeight, fieldRowsHeight, nudgedFieldHeight } from "./field-card-model";

describe("clampFieldHeight", () => {
  it("keeps a height inside the bounds and rounds it", () => {
    expect(clampFieldHeight(200.4)).toBe(200);
    expect(clampFieldHeight(10)).toBe(FIELD_HEIGHT_MIN);
    expect(clampFieldHeight(5000)).toBe(FIELD_HEIGHT_MAX);
  });
});

describe("fieldRowsHeight", () => {
  it("adds the body padding to the rows", () => {
    expect(fieldRowsHeight(8, 19.6)).toBe(181);
    expect(fieldRowsHeight(20, 21)).toBe(444);
  });
});

describe("nudgedFieldHeight", () => {
  it("moves 20px per arrow key and 80px with Shift", () => {
    expect(nudgedFieldHeight(200, "ArrowDown", false)).toBe(220);
    expect(nudgedFieldHeight(200, "ArrowUp", false)).toBe(180);
    expect(nudgedFieldHeight(200, "ArrowDown", true)).toBe(280);
  });

  it("stays inside the bounds", () => {
    expect(nudgedFieldHeight(FIELD_HEIGHT_MIN, "ArrowUp", true)).toBe(FIELD_HEIGHT_MIN);
    expect(nudgedFieldHeight(FIELD_HEIGHT_MAX, "ArrowDown", false)).toBe(FIELD_HEIGHT_MAX);
  });

  it("ignores keys that do not resize", () => {
    expect(nudgedFieldHeight(200, "Enter", false)).toBeNull();
    expect(nudgedFieldHeight(200, "ArrowLeft", true)).toBeNull();
  });
});
