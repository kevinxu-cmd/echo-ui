import { afterEach, describe, expect, it } from "vitest";

import {
  closeGlobalSearch,
  getSearchOverlaySnapshot,
  openGlobalSearch,
  resetGlobalSearch,
  toggleGlobalSearch,
} from "./search-overlay-store";

afterEach(() => {
  resetGlobalSearch();
});

describe("search-overlay-store", () => {
  it("opens on All by default and on a preselected facet when given one", () => {
    openGlobalSearch();
    expect(getSearchOverlaySnapshot()).toEqual({ open: true, facet: "all" });
    openGlobalSearch("runs");
    expect(getSearchOverlaySnapshot()).toEqual({ open: true, facet: "runs" });
  });

  it("resets the facet to All on close, so the next open starts clean", () => {
    openGlobalSearch("chats");
    closeGlobalSearch();
    expect(getSearchOverlaySnapshot()).toEqual({ open: false, facet: "all" });
  });

  it("toggles, so a second ⌘K closes", () => {
    toggleGlobalSearch();
    expect(getSearchOverlaySnapshot().open).toBe(true);
    toggleGlobalSearch();
    expect(getSearchOverlaySnapshot().open).toBe(false);
  });

  it("returns a referentially stable snapshot when nothing changed", () => {
    const before = getSearchOverlaySnapshot();
    closeGlobalSearch();
    expect(getSearchOverlaySnapshot()).toBe(before);
  });
});
