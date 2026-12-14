import { describe, expect, it } from "vitest";

import { isPlainRowClick } from "./table-row";

describe("isPlainRowClick", () => {
  const base = { detail: 1, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };

  it.each([
    ["plain left click", {}, true],
    ["second click of a double click", { detail: 2 }, true],
    ["keyboard activation", { detail: 0 }, false],
    ["meta click", { metaKey: true }, false],
    ["ctrl click", { ctrlKey: true }, false],
    ["shift click", { shiftKey: true }, false],
    ["alt click", { altKey: true }, false],
  ])("%s → %s", (_label, patch, expected) => {
    expect(isPlainRowClick({ ...base, ...patch })).toBe(expected);
  });
});
