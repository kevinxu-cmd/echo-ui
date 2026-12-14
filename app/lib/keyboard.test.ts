import { describe, expect, it } from "vitest";
import { isImeComposing } from "./keyboard";

describe("isImeComposing", () => {
  it("treats an Enter that picks an IME candidate as composing", () => {
    expect(isImeComposing(new KeyboardEvent("keydown", { key: "Enter", isComposing: true }))).toBe(true);
    expect(isImeComposing(new KeyboardEvent("keydown", { key: "Enter", keyCode: 229 }))).toBe(true);
    expect(isImeComposing(new KeyboardEvent("keydown", { key: "Enter", keyCode: 13 }))).toBe(false);
  });
});
