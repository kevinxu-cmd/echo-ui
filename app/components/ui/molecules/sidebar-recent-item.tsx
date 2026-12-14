import { type ReactNode } from "react";
import { Link, type To } from "react-router";

import { cn } from "~/utils/cn";

export type SidebarRecentItemProps = {
  /**
   * Link target, widened to router `To` so a row that navigates by query
   * string (the Dataroom's `?file=`) can pass the object form rather than
   * hand-building and re-encoding the URL at the call site.
   * prefetch="intent" is applied automatically.
   */
  to: To;
  /** Primary line. */
  title: string;
  /** Right-aligned secondary line, e.g. "2h ago" or "Dataroom · 12 KB". */
  meta?: ReactNode;
  /** Highlights the row as the current selection. */
  active?: boolean;
  /**
   * Optional row-end affordance (e.g. an overflow menu). Hidden until the row
   * is hovered/focused-within so it doesn't compete with the title/meta at
   * rest. The Link keeps owning navigation - trailing content stops its own
   * click propagation so it never triggers the row's navigation.
   */
  trailing?: ReactNode;
  /**
   * Rendered after the title, right-aligned and always visible (unlike
   * `trailing`, which is hover-revealed). Single-line rows only, like the
   * inverse of `meta`. Used for the Priority status dot.
   */
  inlineTrailing?: ReactNode;
  leading?: ReactNode;
  /**
   * Compact single-line row: the 32px every recents list in the app draws,
   * `h-8` for the same reason `NavItem` is `h-8` - a row of titles in the rail
   * and a row of destinations above it are the same kind of object, so they
   * cannot be two heights. Drops `meta`, which needs the two-line box.
   */
  singleLine?: boolean;
  /** Overrides the accessible name when the visible title alone is not enough. */
  "aria-label"?: string;
  /** Extra click handling alongside navigation, e.g. closing the Priority panel. */
  onClick?: () => void;
};

/**
 * A recent chat, agent, or document in the sidebar: its title and, when there
 * is room, a line of detail.
 *
 * Titles here are written by people and are often long, so the row truncates
 * rather than wrapping. `meta` adds a right-aligned second line, such as an
 * age or a size. `singleLine` makes a 32px row, the height of a `NavItem`, and
 * drops `meta`; `inlineTrailing` then holds a small marker that is always
 * visible, such as a status dot. `active` highlights the row that is open.
 *
 * `trailing` holds a row action, such as an overflow menu. It stays hidden
 * until the row is hovered or the action has keyboard focus, and a click on it
 * does not follow the row's link.
 */
export function SidebarRecentItem({
  to,
  title,
  meta,
  active = false,
  trailing,
  inlineTrailing,
  leading,
  singleLine = false,
  "aria-label": ariaLabel,
  onClick,
}: SidebarRecentItemProps) {
  return (
    <div className="group relative w-full shrink-0">
      <Link
        to={to}
        prefetch="intent"
        aria-current={active ? "page" : undefined}
        aria-label={ariaLabel}
        onClick={onClick}
        className={cn(
          "flex w-full shrink-0 overflow-hidden rounded-[10px] px-[8px] transition-colors duration-base ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          singleLine
            ? "h-8 items-center gap-[8px] py-[4px]"
            : "h-[56px] flex-col justify-center gap-[2px] py-[8px]",
          trailing ? "pr-[36px]" : "",
          active
            ? "bg-[var(--bg-tertiary)]"
            : "hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)]",
        )}
      >
        {singleLine && leading != null ? (
          <span className="flex shrink-0 items-center">{leading}</span>
        ) : null}
        <p
          className={cn(
            "truncate text-body text-[var(--text-primary)]",
            // Only in the single-line row, whose main axis is horizontal. A
            // flex-row child defaults to min-width:auto, and `truncate` sets
            // nowrap, so without min-w-0 the paragraph cannot shrink below its
            // full text width: the title gets hard-clipped by the row's
            // overflow-hidden with no ellipsis. The two-line branch is
            // flex-col, where stretch already gives the paragraph full width,
            // and adding flex-1 there would make it grow vertically - which
            // would break the append-only contract.
            singleLine && "min-w-0 flex-1",
          )}
        >
          {title}
        </p>
        {singleLine && inlineTrailing != null ? (
          <span className="flex shrink-0 items-center">{inlineTrailing}</span>
        ) : null}
        {!singleLine && meta != null ? (
          <div className="flex items-center justify-end text-caption font-medium text-[var(--text-secondary)]">
            <span className="truncate">{meta}</span>
          </div>
        ) : null}
      </Link>
      {trailing ? (
        <div
          // `has-[[data-state=open]]` is what keeps an opened overflow menu's
          // own trigger on screen. A menu portals its content, so focus leaves
          // this subtree the moment it opens: `focus-within` goes false, and
          // with only hover left the trigger fades out from under the menu it
          // is still anchoring as soon as the pointer travels to that menu.
          className="absolute right-[8px] top-1/2 z-10 shrink-0 -translate-y-1/2 opacity-0 transition-opacity duration-fast ease-out group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100"
          onClick={(e) => e.stopPropagation()}
        >
          {trailing}
        </div>
      ) : null}
    </div>
  );
}
