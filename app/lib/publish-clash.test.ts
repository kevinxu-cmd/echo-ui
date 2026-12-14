import { describe, expect, it } from "vitest";

import { findPublishClash, normalizeName, type PublishedRef } from "./publish-clash";

function ref(id: string, overrides: Partial<PublishedRef> = {}): PublishedRef {
  return {
    id,
    name: `Item ${id}`,
    sourceDraftId: null,
    ownedByUser: true,
    publishedByName: null,
    sourceVersionId: null,
    publishedAt: 0,
    ...overrides,
  };
}

describe("normalizeName", () => {
  it.each([
    ["  Booking   advice ", "booking advice"],
    ["BOOKING ADVICE", "booking advice"],
    ["Ｂｏｏｋｉｎｇ", "booking"],
  ])("%j reads as %j", (raw, expected) => {
    expect(normalizeName(raw)).toBe(expected);
  });
});

describe("findPublishClash", () => {
  it("is null when nothing matches", () => {
    expect(findPublishClash({ name: "Fresh", draftId: "d1" }, [ref("a", { name: "Other" })])).toBeNull();
  });

  it("reports an earlier publish of the same draft, newest first, with the count", () => {
    const clash = findPublishClash({ name: "Renamed since", draftId: "d1" }, [
      ref("old", { sourceDraftId: "d1", publishedAt: 10 }),
      ref("new", { sourceDraftId: "d1", publishedAt: 30 }),
      ref("unrelated", { sourceDraftId: "d2", publishedAt: 50 }),
    ]);
    expect(clash).toEqual({ kind: "republish", latest: expect.objectContaining({ id: "new" }), count: 2 });
  });

  it("prefers the same-draft case over a name match", () => {
    const clash = findPublishClash({ name: "Shared", draftId: "d1" }, [
      ref("other", { name: "Shared", sourceDraftId: "d9", publishedAt: 99 }),
      ref("mine", { name: "Mine", sourceDraftId: "d1", publishedAt: 1 }),
    ]);
    expect(clash?.kind).toBe("republish");
  });

  it("matches an unrelated item by name, ignoring case and spacing", () => {
    const clash = findPublishClash({ name: " booking  ADVICE", draftId: "d1" }, [
      ref("theirs", { name: "Booking advice", sourceDraftId: "d2", ownedByUser: false, publishedByName: "Dana" }),
    ]);
    expect(clash).toEqual({ kind: "name", other: expect.objectContaining({ id: "theirs" }) });
  });

  it("ignores a blank name", () => {
    expect(findPublishClash({ name: "  ", draftId: null }, [ref("a", { name: "" })])).toBeNull();
  });
});
