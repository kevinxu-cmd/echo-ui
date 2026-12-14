/**
 * The `@` mention list (design §5.2). Anchored to the composer card rather than
 * to the caret: caret-following would need a mirror element to measure, and at
 * this column width the card edge reads fine.
 *
 * Key handling deliberately lives in the composer, since the events land on the
 * textarea. This component renders the list and owns the index arithmetic.
 */
import { useRef, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { FileText, Folder } from "lucide-react";

import { cn } from "~/utils/cn";
import { MENU_ICON_CLASS, MENU_ROW_CLASS } from "~/components/ui/molecules/menu";
import { Flyout } from "./composer-flyout";
import type { MentionItem } from "./chat-mention-core";

export type ChatMentionPopoverProps = {
  open: boolean;
  items: MentionItem[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  onAccept: (item: MentionItem) => void;
  anchorRef: RefObject<HTMLElement | null>;
  /**
   * Id for the listbox, minted by the composer. It owns the id because focus
   * stays in its textarea: `aria-controls` and `aria-activedescendant` are set
   * there, and both have to name elements rendered here.
   */
  listboxId: string;
};

/**
 * Width of the panel. Fixed rather than inherited from the anchor: the anchor
 * is the whole composer card, and a 764px list of filenames would be absurd.
 */
const MENTION_PANEL_WIDTH = 320;

/** Wrapping index step. Returns 0 for an empty list so callers need no guard. */
export function nextMentionIndex(current: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (current + delta + length) % length;
}

/** Id of one row, so the composer's `aria-activedescendant` can name it. */
export function mentionOptionId(listboxId: string, index: number): string {
  return `${listboxId}-option-${index}`;
}

export function ChatMentionPopover({
  open,
  items,
  activeIndex,
  onActiveIndexChange,
  onAccept,
  anchorRef,
  listboxId,
}: ChatMentionPopoverProps) {
  const { t } = useTranslation("common");
  const panelRef = useRef<HTMLDivElement>(null);
  /**
   * The row actually highlighted, wrapped into range exactly as the composer
   * wraps it for `aria-activedescendant` and for Enter. A list can shrink under
   * a query that never changed - the dataroom loading in, say - and without the
   * same wrap here assistive tech would be told row 0 is active while nothing
   * on screen was painted.
   */
  const highlightedIndex = nextMentionIndex(activeIndex, 0, items.length);

  return (
    // `presentation` because this panel holds a listbox; the flyout's default
    // `menu` role may own only menuitems, and would make the listbox invalid.
    //
    // `above` at a fixed width, not the default `top`: that mode opens beside
    // the anchor at the anchor's own width, which for a max-w-[764px] card means
    // a 764px panel that overflows every realistic viewport, flips left, and
    // clamps to the screen edge on top of the transcript. Design §5.2 wants the
    // list over the textarea, left-aligned to the card.
    <Flyout
      anchorRef={anchorRef}
      panelRef={panelRef}
      open={open}
      align="above"
      width={MENTION_PANEL_WIDTH}
      role="presentation"
    >
      <ul
        id={listboxId}
        role="listbox"
        aria-label={t("chat.mention.label")}
        className="max-h-[280px] overflow-y-auto"
      >
        {items.length === 0 ? (
          <li role="presentation" className="px-2.5 py-[5px] text-small text-[var(--text-muted)]">
            {t("chat.mention.empty")}
          </li>
        ) : (
          items.map((item, index) => {
            const Icon = item.kind === "folder" ? Folder : FileText;
            return (
              // `presentation` keeps the listbox owning only its options: an
              // `li`'s implicit `listitem` role is not a legal child.
              <li key={`${item.kind}:${item.id}`} role="presentation">
                <button
                  type="button"
                  id={mentionOptionId(listboxId, index)}
                  role="option"
                  aria-selected={index === highlightedIndex}
                  onMouseEnter={() => onActiveIndexChange(index)}
                  // Keep focus in the textarea: a blur would close the popover
                  // before the click lands.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onAccept(item)}
                  className={cn(
                    // Hover paints the same colour the active row uses, so a
                    // pointer still gets feedback however the composer wires
                    // `onActiveIndexChange`. No transition, deliberately: the
                    // highlight has to keep up with a held arrow key.
                    MENU_ROW_CLASS,
                    "w-full text-left text-[var(--text-primary)] transition-none hover:bg-[var(--bg-tertiary)]",
                    index === highlightedIndex && "bg-[var(--bg-tertiary)]",
                  )}
                >
                  <span aria-hidden className={MENU_ICON_CLASS}>
                    <Icon />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {item.parentName && (
                    <span className="max-w-[120px] shrink-0 truncate text-small text-[var(--text-muted)]">
                      {item.parentName}
                    </span>
                  )}
                </button>
              </li>
            );
          })
        )}
      </ul>
    </Flyout>
  );
}
