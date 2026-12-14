/**
 * Placement arithmetic for the composer flyout's `align="above"` mode, kept out
 * of the component so it can be tested against real numbers rather than through
 * a rendered popover.
 *
 * The panel is pinned by its BOTTOM edge to the anchor's top edge and grows
 * upward, so the only space it can normally use is the room above the anchor.
 * That is fine for a short anchor. The composer card is not short: with
 * `useAutosizeTextarea(input, 17)` a full draft takes it past 540px, and in a
 * 460-700px window that leaves 12-75px above it - a mention list clamped to one
 * visible row. So when the room above cannot seat a usable list, the panel stops
 * respecting the anchor's top edge and overlays the top of the anchor instead,
 * which is the only place left with room.
 */

/** Tallest the panel may ever be, room permitting. */
export const MAX_PANEL_HEIGHT = 360;

/**
 * Shortest usable list - about five rows. Below this the panel stops sitting on
 * the anchor's top edge and overlays the anchor rather than shrinking further.
 */
export const MIN_PANEL_HEIGHT = 160;

/** Gap kept between the panel and the viewport edge. */
export const VIEWPORT_MARGIN = 8;

export type AboveRect = { top: number; left: number };

export type AbovePlacement = {
  /** Distance from the viewport's bottom edge to the panel's bottom edge. */
  bottom: number;
  left: number;
  minWidth: number;
  width: number;
  maxHeight: number;
};

/**
 * Places the panel above `rect`, falling back to overlaying the anchor's top
 * when the room above it is too small to seat a usable list.
 *
 * `insetLeft` is the anchor's border + padding, so the list lines up with the
 * text inside the composer card rather than with the card's edge. `gap` lifts
 * the panel that far off the anchor's top edge.
 */
export function placeAbove({
  rect,
  viewportWidth,
  viewportHeight,
  width,
  insetLeft,
  gap = 0,
}: {
  rect: AboveRect;
  viewportWidth: number;
  viewportHeight: number;
  width: number;
  insetLeft: number;
  gap?: number;
}): AbovePlacement {
  const panelWidth = Math.min(width, viewportWidth - 2 * VIEWPORT_MARGIN);
  // Everything below treats the gap as part of the anchor.
  const top = rect.top - gap;

  // What the viewport itself can hold, and what is free above the anchor.
  const viewportMax = Math.max(0, viewportHeight - 2 * VIEWPORT_MARGIN);
  const roomAbove = Math.max(0, top - VIEWPORT_MARGIN);

  /*
   * Take the room above when it seats a usable list, otherwise take the minimum
   * usable height - always clamped to what the viewport and the design cap
   * allow. When `roomAbove` already exceeds MIN_PANEL_HEIGHT this is exactly the
   * old `min(MAX, roomAbove)`, so tall windows are unaffected.
   */
  const maxHeight = Math.min(
    MAX_PANEL_HEIGHT,
    viewportMax,
    Math.max(roomAbove, MIN_PANEL_HEIGHT),
  );

  /*
   * Sit on the anchor's top edge whenever that leaves the panel on screen. When
   * it does not, push the bottom edge down just far enough for the panel's top
   * to clear the viewport top, which overlays the top of the anchor.
   */
  const bottom = viewportHeight - Math.max(top, maxHeight + VIEWPORT_MARGIN);

  return {
    bottom,
    left: Math.max(
      VIEWPORT_MARGIN,
      Math.min(rect.left + insetLeft, viewportWidth - VIEWPORT_MARGIN - panelWidth),
    ),
    minWidth: panelWidth,
    width: panelWidth,
    maxHeight,
  };
}
