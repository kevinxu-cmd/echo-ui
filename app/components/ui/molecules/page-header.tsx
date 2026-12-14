import type { ReactNode } from "react";

import { cn } from "~/utils/cn";

interface PageHeaderProps {
  /** The left side: the title and anything beside it, such as a badge or a switcher. Takes the free space and never clips, so a dropdown anchored in it stays visible. */
  leading: ReactNode;
  /** The right side: actions, details, or an overflow menu. Pinned to the right. */
  trailing: ReactNode;
  /** An optional middle part, centered over the whole bar, so leading and trailing content of different widths never pushes it off center. */
  center?: ReactNode;
  /** Rendered directly below the bar, such as a save error. */
  banner?: ReactNode;
  className?: string;
  /** Names the header landmark, for a page with more than one header. */
  "aria-label"?: string;
}

/**
 * The header every screen uses: a floating bar with the title on the left and
 * the actions on the right.
 *
 * Page headers are the first thing to drift when each screen builds its own,
 * so every screen uses this one. It fixes the bar at 48px tall and gives you
 * slots for the content: `leading` for the title, `trailing` for the actions,
 * an optional `center` for something like a mode switch, and `banner` for a
 * strip below the bar. The examples set the title with `Heading` at the `h7`
 * size.
 *
 * Keep one primary action in `trailing`, and make the rest secondary.
 */
export function PageHeader({ leading, trailing, center, banner, className, "aria-label": ariaLabel }: PageHeaderProps) {
  return (
    <>
      <header
        aria-label={ariaLabel}
        className={cn(
          "relative flex h-[48px] min-h-[48px] w-full shrink-0 items-center justify-between gap-3 rounded-lg border border-solid border-border-subtle bg-[var(--bg-secondary)] px-3 py-[8px] shadow-bevel-strong",
          className,
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">{leading}</div>
        {center != null && (
          <div className="pointer-events-auto absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2">
            {center}
          </div>
        )}
        <div className="flex shrink-0 items-center justify-end gap-2">{trailing}</div>
      </header>
      {banner}
    </>
  );
}
