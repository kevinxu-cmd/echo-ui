/**
 * Stack geometry for the toast viewport, kept pure so it can be tested without
 * a DOM.
 *
 * The stack is bottom-anchored: every toast shares a bottom edge and is lifted
 * into place with `translateY`, so index 0 is the front (newest, full size) and
 * higher indices sit behind and above it.
 *
 * Two modes:
 *
 * COLLAPSED is the resting state. Each toast behind the front peeks out by
 * `TOAST_LIFT` and shrinks by `TOAST_SCALE_STEP`, and - the detail that makes
 * uneven content stack cleanly - is clamped to the front toast's height. Left
 * at their natural heights, a two-line toast behind a one-line one produces a
 * ragged edge instead of a stack.
 *
 * EXPANDED is the hover state. Toasts fan out to their real heights, each
 * offset by everything in front of it plus a gap, at full scale.
 */

/** Gap between toasts once the stack is expanded (`--space-12`). */
export const TOAST_GAP = 12;

/** How far each collapsed toast peeks above the one in front (`--space-12`). */
export const TOAST_LIFT = 12;

/** Scale shed per step back in the collapsed stack. */
export const TOAST_SCALE_STEP = 0.05;

/** Toasts past this depth are faded out and stop taking pointer events. */
export const VISIBLE_TOASTS = 3;

export type ToastGeometry = {
  /** Negative moves the toast up, away from the bottom-anchored front. */
  translateY: number;
  scale: number;
  opacity: number;
  zIndex: number;
  /** `null` means natural height; a number clamps the collapsed stack. */
  height: number | null;
  interactive: boolean;
};

export function toastGeometry({
  index,
  total,
  expanded,
  frontHeight,
  heightsBefore,
}: {
  /** 0 = front of the stack. */
  index: number;
  total: number;
  expanded: boolean;
  /** Measured height of the front toast; drives the collapsed clamp. */
  frontHeight: number;
  /** Summed measured heights of every toast in front of this one. */
  heightsBefore: number;
}): ToastGeometry {
  const visible = index < VISIBLE_TOASTS;
  const shared = {
    opacity: visible ? 1 : 0,
    // Front toast paints above the ones behind it.
    zIndex: total - index,
    interactive: visible,
  };

  if (expanded) {
    return {
      ...shared,
      // Subtracted from zero rather than negated, so the front toast lands on
      // +0 and serialises as "translateY(0px)" instead of "translateY(-0px)".
      translateY: 0 - (heightsBefore + TOAST_GAP * index),
      scale: 1,
      height: null,
    };
  }

  return {
    ...shared,
    translateY: 0 - TOAST_LIFT * index,
    scale: 1 - TOAST_SCALE_STEP * index,
    height: index === 0 ? null : frontHeight,
  };
}

/**
 * Height each toast must bridge with its `::after` so the pointer never falls
 * through the gap between two expanded toasts. Losing hover mid-stack would
 * collapse it and resume every dismiss timer while the user is still reading.
 *
 * Collapsed toasts overlap, so there is nothing to bridge.
 */
export function toastGapFillHeight(expanded: boolean): number {
  return expanded ? TOAST_GAP : 0;
}
