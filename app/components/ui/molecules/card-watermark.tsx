import { type LucideIcon } from "lucide-react";

import { cn } from "~/utils/cn";

export type CardWatermarkProps = {
  /** The icon that stands for the card's kind, such as `Workflow` from lucide-react. */
  glyph: LucideIcon;
  /**
   * The glyph's color, usually the leading accent of the card's banner art, as
   * a `var()` token. Drawing the glyph in the banner's own accent keeps it
   * legible in both themes and ties it to the color family it sits on.
   */
  accent: string;
  /** Size and position, and any hover transform. The caller picks the corner the glyph bleeds off. */
  className?: string;
};

/**
 * An oversized, faint glyph that bleeds off a card's corner and names the
 * card's kind at a glance, such as a workflow.
 *
 * At this size the glyph stops being an icon you identify and becomes a
 * silhouette you absorb, so a card can say what it is without spending a label
 * on it. The watermark is always hidden from assistive technology, so state the
 * kind in text as well, such as in the card's subtitle or the page it sits on.
 *
 * It is absolutely positioned and drawn at the icon's default 24px, so give it
 * a size and a corner through `className`, as the workflow cards on Home do
 * with `-bottom-4 -right-4 size-[80px]`. Make the card `relative` and
 * `overflow-hidden`, since the glyph is deliberately larger than the corner it
 * sits in, and keep the card's text in a `relative` element so it paints
 * above. Pass the accent as a color token rather than a literal color, so it
 * follows the theme; the glyph draws it at 18% opacity.
 */
export function CardWatermark({ glyph: Glyph, accent, className }: CardWatermarkProps) {
  return (
    <Glyph
      aria-hidden
      className={cn("pointer-events-none absolute opacity-[0.18]", className)}
      style={{ color: accent }}
      // Thin and absolute: a stroke that scaled with the glyph would be a 6px
      // outline at this size and would read as a logo rather than as texture.
      strokeWidth={1.1}
      absoluteStrokeWidth
    />
  );
}
