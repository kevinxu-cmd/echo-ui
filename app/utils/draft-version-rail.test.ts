import { describe, expect, it } from "vitest";

import {
  buildDraftVersionRailItems,
  draftVersionRailLabel,
  isViewingHistoricalVersion,
} from "./draft-version-rail";

describe("buildDraftVersionRailItems", () => {
  const versions = [
    {
      id: "v1",
      createdAt: 1000,
      title: "v1",
    },
    {
      id: "v2",
      createdAt: 2000,
      title: "v2",
    },
  ] as const;

  it("marks head by id and numbers newest highest", () => {
    const rows = buildDraftVersionRailItems([...versions], "v2", "You", "UTC");
    expect(rows.map((r) => r.id)).toEqual(["v2", "v1"]);
    expect(rows[0]?.current).toBe(true);
    expect(rows[0]?.n).toBe(2);
    expect(rows[1]?.n).toBe(1);
  });

  it("prepends placeholder head until loader catches up", () => {
    const rows = buildDraftVersionRailItems([...versions], "v3", "You", "UTC", {
      placeholderHead: { id: "v3", title: "v3", date: "Jun 1", author: "You" },
    });
    expect(rows[0]?.id).toBe("v3");
    expect(rows[0]?.current).toBe(true);
    expect(rows).toHaveLength(3);
  });
});

describe("draftVersionRailLabel", () => {
  it("uses the version's own title, which is what the rail row shows", () => {
    const rows = buildDraftVersionRailItems(
      [
        { id: "a", createdAt: 1000, title: "v1" },
        { id: "b", createdAt: 2000, title: "v7" },
        { id: "c", createdAt: 3000, title: "v8" },
      ],
      "c",
      "You",
      "UTC",
    );
    expect(rows.map(draftVersionRailLabel)).toEqual(["v8", "v7", "v1"]);
    expect(rows.map((r) => r.n)).toEqual([3, 2, 1]);
  });

  it("keeps a renamed version's title", () => {
    expect(draftVersionRailLabel({ n: 2, title: "Before refactor" })).toBe("Before refactor");
  });

  it("falls back to v{n} for the optimistic 'Saved' placeholder and blank titles", () => {
    expect(draftVersionRailLabel({ n: 4, title: "Saved" })).toBe("v4");
    expect(draftVersionRailLabel({ n: 4, title: "" })).toBe("v4");
  });
});

describe("isViewingHistoricalVersion", () => {
  it("is true only for a selection other than head", () => {
    expect(isViewingHistoricalVersion(null, "v2")).toBe(false);
    expect(isViewingHistoricalVersion("v2", "v2")).toBe(false);
    expect(isViewingHistoricalVersion("v1", "v2")).toBe(true);
  });
});
