import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";

import { SectionHeader } from "~/components/ui/molecules/section-header";
import { cn } from "~/utils/cn";

/**
 * Two, then three, then four columns, and past that no card grows wider than
 * 320px: each container step adds a column the moment one more 320px card
 * (plus its 12px gap) would otherwise be stretched, which keeps description
 * lines a readable length on wide screens. The steps read the grid's own
 * width, so it must sit inside an `@container` (see the two render sites).
 * {@link COLUMN_RANGES} repeats these steps; change both together.
 */
export const LIBRARY_SECTION_GRID_CLASS =
  "grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 @min-[1317px]:grid-cols-5 @min-[1649px]:grid-cols-6 @min-[1981px]:grid-cols-7 @min-[2313px]:grid-cols-8 @min-[2645px]:grid-cols-9 @min-[2977px]:grid-cols-10 @min-[3309px]:grid-cols-11 @min-[3641px]:grid-cols-12";

export const LIBRARY_SECTION_PREVIEW_LIMIT = 8;

/** The most columns the grid reaches; a row-based preview renders this many cards per row and lets CSS hide the rest. */
const MAX_COLUMNS = 12;

/**
 * Each width range of {@link LIBRARY_SECTION_GRID_CLASS} with its column count,
 * and the classes that act only inside that range: `cards` hides every card
 * past the third row, `hide` hides an element outright. The ranges do not
 * overlap, so no class has to undo another, and because CSS decides, the server
 * render is already right at every width. Tailwind only sees literal class
 * names, which is why each one is spelled out.
 */
const COLUMN_RANGES = [
  { columns: 2, cards: "max-sm:[&>*:nth-child(n+7)]:hidden", hide: "max-sm:hidden" },
  { columns: 3, cards: "sm:max-xl:[&>*:nth-child(n+10)]:hidden", hide: "sm:max-xl:hidden" },
  { columns: 4, cards: "xl:@max-[1317px]:[&>*:nth-child(n+13)]:hidden", hide: "xl:@max-[1317px]:hidden" },
  { columns: 5, cards: "@min-[1317px]:@max-[1649px]:[&>*:nth-child(n+16)]:hidden", hide: "@min-[1317px]:@max-[1649px]:hidden" },
  { columns: 6, cards: "@min-[1649px]:@max-[1981px]:[&>*:nth-child(n+19)]:hidden", hide: "@min-[1649px]:@max-[1981px]:hidden" },
  { columns: 7, cards: "@min-[1981px]:@max-[2313px]:[&>*:nth-child(n+22)]:hidden", hide: "@min-[1981px]:@max-[2313px]:hidden" },
  { columns: 8, cards: "@min-[2313px]:@max-[2645px]:[&>*:nth-child(n+25)]:hidden", hide: "@min-[2313px]:@max-[2645px]:hidden" },
  { columns: 9, cards: "@min-[2645px]:@max-[2977px]:[&>*:nth-child(n+28)]:hidden", hide: "@min-[2645px]:@max-[2977px]:hidden" },
  { columns: 10, cards: "@min-[2977px]:@max-[3309px]:[&>*:nth-child(n+31)]:hidden", hide: "@min-[2977px]:@max-[3309px]:hidden" },
  { columns: 11, cards: "@min-[3309px]:@max-[3641px]:[&>*:nth-child(n+34)]:hidden", hide: "@min-[3309px]:@max-[3641px]:hidden" },
  { columns: 12, cards: "", hide: "@min-[3641px]:hidden" },
] as const;

/** Rows a row-based preview shows; the only one in use. */
const PREVIEW_ROWS = 3;

/** Hides every card past the third row, at whatever column count the width gives. */
const THREE_ROWS_CLASS = COLUMN_RANGES.map((range) => range.cards).join(" ");

/**
 * Hides "View all" in the ranges where three rows already hold every item, or
 * returns null when no range needs it.
 */
export function threeRowViewAllClass(count: number): string | null {
  const hidden = COLUMN_RANGES.filter((range) => count <= range.columns * PREVIEW_ROWS);
  if (hidden.length === COLUMN_RANGES.length) return null;
  return hidden.map((range) => range.hide).join(" ");
}

const EMPTY_CLASS =
  "col-span-full flex items-center justify-center rounded-[10px] border border-dashed border-[var(--border-subtle)] px-6 text-center";

const EMPTY_ROWS = 2;
const ROW_GAP_PX = 12;
const FALLBACK_CARD_HEIGHT_PX = 248;

export const EMPTY_FALLBACK_HEIGHT = `${
  EMPTY_ROWS * FALLBACK_CARD_HEIGHT_PX + (EMPTY_ROWS - 1) * ROW_GAP_PX
}px`;

export function reservedHeightFor(cardHeight: number): string {
  return `${EMPTY_ROWS * cardHeight + (EMPTY_ROWS - 1) * ROW_GAP_PX}px`;
}

function useCardRowHeight(
  enabled: boolean,
  sectionRef: React.RefObject<HTMLElement | null>,
): string {
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const container = sectionRef.current?.parentElement;
    if (!container) return;
    const measure = () => {
      const card = container.querySelector<HTMLElement>("[data-library-card]");
      const next = card?.getBoundingClientRect().height ?? 0;
      if (next > 0) setHeight(next);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    const card = container.querySelector<HTMLElement>("[data-library-card]");
    if (card) observer.observe(card);
    return () => observer.disconnect();
  }, [enabled, sectionRef]);
  return reservedHeightFor(height ?? FALLBACK_CARD_HEIGHT_PX);
}

const VIEW_ALL_BUTTON_CLASS =
  "shrink-0 cursor-pointer rounded-[8px] px-1.5 py-0.5 text-small font-medium text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

/**
 * A titled shelf of cards in a library, with an icon and a count beside the
 * title. It shows up to `limit` cards (eight by default), and a View all button
 * when there are more; with no items, it holds the space of two rows of cards
 * and shows `emptyLabel`.
 *
 * The caller renders each card, and `onViewAll` usually opens
 * `LibrarySectionModal` with the full set. When the count covers only the
 * items loaded so far, pass `hasMore`: the count then reads with a plus, such
 * as 24+, and the View all button always shows.
 */
export function LibrarySection<T>({
  id,
  icon,
  title,
  items,
  renderCard,
  onViewAll,
  limit = LIBRARY_SECTION_PREVIEW_LIMIT,
  emptyLabel,
  total,
  hasMore = false,
  threeRows = false,
  headerAction,
}: {
  /** The heading's id, which names the section for assistive technology. */
  id: string;
  /** The icon before the title. */
  icon: LucideIcon;
  title: string;
  items: T[];
  /** Renders one item's card. Give the card a `key`. */
  renderCard: (item: T) => ReactNode;
  /** Called when the reader clicks View all. */
  onViewAll: () => void;
  /** The most cards the section shows before View all. */
  limit?: number;
  /** The text in the empty box when there are no items. */
  emptyLabel?: string;
  /** The size of the whole set, when `items` is only its first page. Null or omitted counts `items`. */
  total?: number | null;
  /** True when more items can still load: the count reads with a plus, and View all always shows. */
  hasMore?: boolean;
  /**
   * Preview three full rows at the current column count instead of `limit`
   * cards, so a wide screen shows a full block rather than a ragged one.
   */
  threeRows?: boolean;
  /** Beside "View all", e.g. the chip that clears a filter. */
  headerAction?: ReactNode;
}) {
  const { t } = useTranslation();
  const count = total ?? items.length;
  // null: "View all" is never needed. A string: the ranges where it hides.
  const viewAllHide = threeRows ? (hasMore ? "" : threeRowViewAllClass(count)) : count > limit || hasMore ? "" : null;
  const shown = threeRows ? PREVIEW_ROWS * MAX_COLUMNS : limit;
  const sectionRef = useRef<HTMLElement>(null);
  const emptyHeight = useCardRowHeight(items.length === 0, sectionRef);

  return (
    // The container is the section itself so the header's "View all" can read
    // the same width the grid does; px-3 leaves its content box the grid's width.
    <section ref={sectionRef} aria-labelledby={id} data-tour={id} className="@container px-3 pb-3 pt-5">
      <SectionHeader
        id={id}
        icon={icon}
        title={title}
        count={hasMore ? `${count}+` : count}
        trailing={
          headerAction || viewAllHide !== null ? (
            <span className="flex shrink-0 items-center gap-2">
              {headerAction}
              {viewAllHide !== null ? (
                <button
                  type="button"
                  className={cn(VIEW_ALL_BUTTON_CLASS, viewAllHide)}
                  aria-haspopup="dialog"
                  onClick={onViewAll}
                >
                  {t("library.viewAll", "View all")}
                </button>
              ) : null}
            </span>
          ) : null
        }
      />
      <div className={cn(LIBRARY_SECTION_GRID_CLASS, threeRows && THREE_ROWS_CLASS)}>
        {items.length === 0 ? (
          <div className={EMPTY_CLASS} style={{ minHeight: emptyHeight }}>
            <p className="text-small text-[var(--text-muted)]">{emptyLabel}</p>
          </div>
        ) : (
          items.slice(0, shown).map((item) => renderCard(item))
        )}
      </div>
    </section>
  );
}
