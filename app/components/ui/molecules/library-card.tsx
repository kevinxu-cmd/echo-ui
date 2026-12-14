import { type ReactNode } from "react";

import { PINNED_BADGE_CLASS, PinnedMark } from "~/components/ui/atoms/pinned-mark";
import { cn } from "~/utils/cn";
import type { CardArt } from "~/utils/card-art";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Up to two tags as pills, then a +N count for the rest. `DataTable` re-exports it for tag columns. */
export function TagsCell({ tags }: { tags: string[] }) {
  if (tags.length === 0) return <span className="truncate text-[var(--text-disabled)]">-</span>;
  return (
    <span className="flex min-w-0 items-center gap-1">
      {tags.slice(0, 2).map((t) => (
        <Tooltip key={t} label={t}>
          <span
            className="inline-flex min-w-0 items-center overflow-hidden rounded-md shadow-elevation-0 border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[8px] py-[4px] text-[11px] font-medium leading-none text-[var(--text-secondary)]"
          >
            <span className="min-w-0 truncate">{t}</span>
          </span>
        </Tooltip>
      ))}
      {tags.length > 2 ? (
        <span className="shrink-0 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
          +{tags.length - 2}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Clamp + reserved height per blurb line count, spelled out because Tailwind
 * only sees class names it can find as complete literals. Heights are the line
 * count times the blurb's 16px leading.
 */
const BLURB_CLAMP_CLASS = {
  2: "line-clamp-2 min-h-[32px]",
  3: "line-clamp-3 min-h-[48px]",
} as const;

export type LibraryCardProps = {
  id?: string;
  className?: string;
  /**
   * Absolutely-positioned interactive layer (`absolute inset-0 z-0`): libraries
   * pass a Link, selection surfaces a button. Card content sits above it as
   * pointer-events-none; interactive bits in `headerTrailing` must re-enable
   * pointer events themselves.
   */
  overlay?: ReactNode;
  /** The banner's background: the generated gradient from `cardArt`, keyed on the item's id. */
  art: CardArt;
  /** Leading identity slot, such as an icon badge. Sized by the caller. */
  icon?: ReactNode;
  name: string;
  /** Marks for the tools the item connects to, shown after the name, such as `ConnectorMarks`. */
  connectors?: ReactNode;
  /** Clamped body. A ReactNode so callers can style a placeholder. */
  blurb: ReactNode;
  /**
   * How many lines the blurb clamps to before ellipsis. Agent cards lead with
   * prose so they get three; workflow cards lead with the meta row and keep the
   * prose to two. The matching min-height is reserved either way, so cards in a
   * grid row stay the same height whatever their blurbs do.
   */
  blurbLines?: 2 | 3;
  /** Descriptive row (tags, counts). Omitted entirely when absent. */
  meta?: ReactNode;
  /**
   * Where the meta row sits relative to the blurb. The default bottom-pins it
   * under the blurb (agent cards: name → blurb → tags). `"above-blurb"` puts it
   * straight under the banner instead, for cards whose meta identifies the
   * thing more than the prose does (workflow cards: trigger, size).
   */
  metaPlacement?: "above-blurb" | "below-blurb";
  /**
   * Optional visual band sitting directly above the blurb - workflow cards put
   * a graph thumbnail here. Rendered verbatim and only when present, so cards
   * without one lose the space rather than reserving an empty strip.
   */
  media?: ReactNode;
  /** Tray, leading: provenance. Truncates. */
  trayLeading?: ReactNode;
  /** Tray, trailing: volume. Right-aligned, tabular. */
  trayTrailing?: ReactNode;
  /**
   * Right after the name, e.g. the version badge. It must re-enable pointer
   * events itself, like `headerTrailing`, because the banner is click-through.
   */
  nameBadge?: ReactNode;
  headerTrailing?: ReactNode;
  pinned?: boolean;
  /** Holds the hover border treatment (selection surfaces). */
  selected?: boolean;
  /** Gap between the body's rows (meta, media, blurb); 8px unless a card asks otherwise. */
  bodyGapClassName?: string;
};

/**
 * The two-layer card shared by `AgentCard` and `WorkflowCard`: a content panel
 * floating on a tinted shell, with a tray of details showing below it. The
 * panel opens with a banner of generated card art that carries the icon, the
 * name, and any connector marks.
 *
 * One shell serves both libraries, which keeps them looking like one product.
 * `LibraryCard` knows nothing about agents or workflows; each adapter maps its
 * data onto the slots. It is deliberately not built on `Card`, which is a
 * generic padded surface, so keep the two separate.
 *
 * `blurbLines` clamps the description, and the card reserves the height of
 * that many lines either way, so a grid of cards keeps a common baseline.
 * Agent cards lead with prose and use 3, the default; workflow cards lead with
 * their meta row and use 2, with `metaPlacement="above-blurb"` to put that row
 * under the banner.
 *
 * To make the whole card clickable, pass a link or a button as `overlay`. It
 * covers the card beneath the content, which ignores the pointer, so anything
 * interactive in `headerTrailing` must set `pointer-events-auto`.
 */
export function LibraryCard({
  id,
  className,
  overlay,
  art,
  icon,
  name,
  connectors,
  blurb,
  blurbLines = 3,
  meta,
  metaPlacement = "below-blurb",
  media,
  trayLeading,
  trayTrailing,
  nameBadge,
  headerTrailing,
  pinned = false,
  selected = false,
  bodyGapClassName = "gap-2",
}: LibraryCardProps) {
  // Only the bottom-pinned placement takes `mt-auto`; above the blurb the row
  const metaRow = meta ? (
    <div className={cn("flex min-w-0", metaPlacement === "below-blurb" && "mt-auto")}>{meta}</div>
  ) : null;
  return (
    <div
      id={id}
      data-library-card
      className={cn(
        "group/card relative flex flex-col rounded-[10px] border border-solid border-border-subtle bg-[var(--bg-tertiary)] transition-colors duration-fast ease-out focus-within:border-border-default hover:border-border-default",
        selected && "border-border-default",
        className,
      )}
    >
      {overlay}
      {pinned ? (
        <PinnedMark variant="accent" className={cn("pointer-events-none", PINNED_BADGE_CLASS)} />
      ) : null}
      <div
        className={cn(
          "pointer-events-none relative z-10 -mx-px -mt-px flex flex-1 flex-col overflow-hidden rounded-[10px] border border-solid border-border-subtle bg-[var(--bg-primary)] shadow-elevation-0 transition-[border-color,background-color,box-shadow] duration-fast ease-out group-focus-within/card:border-border-default group-focus-within/card:shadow-elevation-1 group-hover/card:border-border-default group-hover/card:shadow-elevation-1",
          selected && "border-border-default",
        )}
      >
        <div
          className="relative w-full shrink-0 overflow-hidden border-b border-solid border-border-subtle px-2.5 py-2"
          style={{ backgroundImage: art.backgroundImage }}
        >
          {art.streakImage ? (
            <div
              aria-hidden
              className="absolute inset-0"
              style={{ backgroundImage: art.streakImage }}
            />
          ) : null}
          <div className="relative flex w-full items-center gap-2">
            {icon}
            <span className="min-w-0 truncate text-body font-medium leading-[21px] text-[var(--text-primary)]">
              {name}
            </span>
            {nameBadge}
            {connectors}
            {headerTrailing ? (
              <span className="ml-auto flex shrink-0 items-center">{headerTrailing}</span>
            ) : null}
          </div>
        </div>

        {/* Banner, body and tray share the 10px side inset so their text lines up. */}
        <div
          className={cn(
            "flex flex-1 flex-col px-2.5 pb-3 pt-2.5 transition-colors duration-fast ease-out group-hover/card:bg-[var(--bg-hover)]",
            bodyGapClassName,
          )}
        >
          {metaPlacement === "above-blurb" ? metaRow : null}
          {media}
          <p
            className={cn(
              BLURB_CLAMP_CLASS[blurbLines],
              "text-small leading-[16px] text-[var(--text-muted)]",
            )}
          >
            {blurb}
          </p>
          {metaPlacement === "below-blurb" ? metaRow : null}
        </div>
      </div>
      <div className="pointer-events-none relative z-10 flex min-w-0 items-center justify-between gap-2 px-2.5 pb-2 pt-[7px] text-[11px] font-medium leading-[14px] text-[var(--text-muted)]">
        <p className="min-w-0 truncate">{trayLeading}</p>
        {trayTrailing ? <p className="shrink-0 tabular-nums">{trayTrailing}</p> : null}
      </div>
    </div>
  );
}
