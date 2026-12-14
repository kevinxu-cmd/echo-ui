import { describe, expect, it } from "vitest";

import { isApplePlatform } from "./shortcut-hint";

describe("isApplePlatform", () => {
  it.each([
    ["MacIntel", true],
    ["iPhone", true],
    ["iPad", true],
    ["Win32", false],
    ["Linux x86_64", false],
    ["", false],
    [null, false],
  ])("%j → %s", (platform, expected) => {
    expect(isApplePlatform(platform)).toBe(expected);
  });
});
