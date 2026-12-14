/**
 * Row min-width arithmetic, the counterpart to `buildGridTemplate`: the grid
 * template says how a row divides its width, this says the narrowest that
 * width can be. Every table that sets `rowMinWidthClass` derives its literal
 * from here, and pins the literal to this arithmetic in a test - Tailwind only
 * sees complete class names, so the number has to be spelled out.
 */

import {
  LEADING_SELECT_TRACK_PX,
  LEADING_TRACK_PX,
  SELECT_TRACK_PX,
  TABLE_GAP_PX,
  TABLE_GUTTER_PX,
  TRAILING_TRACK_PX,
} from "./data-table";

/**
 * Narrowest a grid track can get: a bare `NNNpx` track, or the lower bound of
 * a `minmax(NNNpx,...)` one. Anything else contributes 0 - no column in the
 * app uses another form, and guessing at one would silently under-size the
 * row.
 */
export function trackMinPx(width: string): number {
  const minmax = /^minmax\(\s*(\d+(?:\.\d+)?)px\s*,/.exec(width);
  if (minmax) return Number(minmax[1]);
  const fixed = /^(\d+(?:\.\d+)?)px$/.exec(width);
  return fixed ? Number(fixed[1]) : 0;
}

/**
 * The width at which a `DataTable` row stops shrinking: every track at its
 * minimum, plus the gaps between them and the two edge gutters. Rows narrower
 * than this let their grid overflow the row box, so the divider, the hover
 * surface and the sticky header all stop at the container edge while the cells
 * scroll past it. Feeding this back in as `rowMinWidthClass` is what keeps the
 * three tracking the cells under horizontal scroll.
 *
 * Disclosure and checkbox together are one `DataTable` track
 * (`LEADING_SELECT_TRACK_PX`, 20 + 8 + 16), not two tracks with a column gap
 * between them - see `buildGridTemplate`.
 */
export function rowMinWidthPx(
  columnWidths: string[],
  opts: { leading?: boolean; selectable?: boolean; trailing?: boolean } = {},
): number {
  const tracks = [
    ...(opts.leading && opts.selectable
      ? [LEADING_SELECT_TRACK_PX]
      : opts.leading
        ? [LEADING_TRACK_PX]
        : opts.selectable
          ? [SELECT_TRACK_PX]
          : []),
    ...columnWidths.map(trackMinPx),
    ...(opts.trailing ? [TRAILING_TRACK_PX] : []),
  ];
  const gaps = Math.max(tracks.length - 1, 0) * TABLE_GAP_PX;
  return tracks.reduce((sum, px) => sum + px, 0) + gaps + TABLE_GUTTER_PX * 2;
}
