import { type ReactNode } from "react";

import { cn } from "~/utils/cn";

/**
 * Whether a row-link click is a plain left click that should be intercepted
 * for selection instead of navigating. Keyboard activations (`detail === 0`)
 * and modified clicks (new tab / window) keep native link behavior.
 */
export function isPlainRowClick(event: {
  detail: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}): boolean {
  return (
    event.detail > 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
  );
}

/**
 * Focus ring geometry for a row's full-bleed overlay link. Matches the hover
 * surface exactly so keyboard focus and pointer hover describe the same shape.
 * Apply to the absolutely-positioned `<Link>` a row uses as its hit target.
 */
export const TABLE_ROW_FOCUS_CLASS =
  "absolute inset-0 z-0 focus:outline-none after:pointer-events-none after:absolute after:inset-y-1 after:inset-x-2 after:rounded-[8px] after:content-[''] focus-visible:after:shadow-[var(--shadow-focus)]";

/**
 * The hover surface, as a pseudo-element rather than a background on the row.
 *
 * Two reasons it is built this way. It insets and rounds without touching the
 * full-bleed divider, so the rules stay edge to edge while the highlight reads
 * as a card. And it animates `opacity` only, so nothing about the row's box
 * changes on hover: no reflow, no sub-pixel shift, no re-rasterised background.
 *
 * `--row-hover` is an alpha tint (see app.css), so it composites onto whatever
 * ground the row already sits on instead of replacing it.
 *
 * `isolate` roots a stacking context per row: the content's `z-10` (above the
 * hover surface and the full-bleed link) must not compete with the table's
 * `sticky z-[2]` header, or scrolled rows paint over it.
 */
const ROW_HOVER_CLASS =
  "group/row relative isolate before:pointer-events-none before:absolute before:inset-y-1 before:inset-x-2 before:rounded-[8px] before:bg-[var(--row-hover)] before:opacity-0 before:content-[''] before:transition-opacity before:duration-fast before:ease-out hover:before:opacity-100 focus-within:before:opacity-100";

export type TableRowProps = {
  id?: string;
  /** Applied to the outer element, alongside the divider (min-widths, etc.). */
  className?: string;
  /** Full-bleed rule beneath the row. */
  divider?: boolean;
  /** Row content. Position it `relative z-10` so it paints above the hover surface. */
  children: ReactNode;
  /**
   * Rendered after the row, OUTSIDE the hover surface: expandable detail that
   * should not light up with the row it hangs from.
   */
  footer?: ReactNode;
  /**
   * Forces the hover surface on without a pointer over the row, for tables
   * whose hover is shared with another view (the Logs chart highlights the
   * round's row and vice versa). Uses the same pseudo-element as pointer
   * hover so the two highlights are pixel-identical.
   */
  hovered?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
};

/**
 * Shared shell for library-style table rows (Agent Library, Workflow Library).
 * Owns the divider and the hover/focus surface so the two tables cannot drift;
 * the caller owns the grid, the cells, and the overlay link.
 */
export function TableRow({
  id,
  className,
  divider = true,
  children,
  footer,
  hovered = false,
  onMouseEnter,
  onMouseLeave,
}: TableRowProps) {
  return (
    // Both wrappers are `role="presentation"`: inside a `DataTable` the child
    // carries `role="row"`, and an ARIA table only owns rows that reach it
    // through generic-free ancestry (spec D8). That also means nothing may sit
    // here beside the row: inside a table the overlay link and any footer go
    // in a row's cell, never directly in these wrappers. Outside a table the
    // role is inert - a plain div has no semantics to strip.
    <div
      id={id}
      role="presentation"
      className={cn(divider && "border-b border-solid border-[var(--border-subtle)]", className)}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div role="presentation" className={cn(ROW_HOVER_CLASS, hovered && "before:opacity-100")}>
        {children}
      </div>
      {footer}
    </div>
  );
}
