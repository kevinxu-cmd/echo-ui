import { describe, expect, it } from "vitest";

import { rowMinWidthPx, trackMinPx } from "./row-min-width";

describe("trackMinPx", () => {
  it.each([
    ["minmax(200px,1.6fr)", 200],
    ["minmax( 120px , 1fr )", 120],
    ["88px", 88],
    ["1fr", 0],
    ["auto", 0],
  ])("reads %s as %i", (track, px) => {
    expect(trackMinPx(track)).toBe(px);
  });
});

describe("rowMinWidthPx", () => {
  it.each([
    [["100px"], {}, 132],
    [["100px", "100px"], {}, 252],
    [["100px"], { selectable: true, trailing: true }, 224],
    [["100px"], { leading: true }, 172],
    [["100px"], { leading: true, selectable: true }, 196],
  ])("sizes %j with %j to %i", (tracks, opts, px) => {
    expect(rowMinWidthPx(tracks, opts)).toBe(px);
  });
});
