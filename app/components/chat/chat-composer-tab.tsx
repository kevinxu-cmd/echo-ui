/**
 * The tab beneath the composer (design §2.2, §3). Narrower than the card and
 * tucked behind its bottom edge, so it reads as sliding out from underneath
 * rather than as a second half of the same card - which is what the deleted
 * context tray looked like.
 *
 * Left: the dataroom breadcrumb, opening the same picker the `+` menu used to
 * host. Right: reranking, which only exists while retrieval is on.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowDownWideNarrow, ChevronDown, ChevronRight, FolderOpen, X } from "lucide-react";
import { Link } from "react-router";

import type { RerankLevel } from "~/lib/chat-setup-prefs";
import { cn } from "~/utils/cn";
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { Flyout } from "./composer-flyout";
import {
  collapseSegments,
  type DataroomBreadcrumb,
} from "./chat-dataroom-breadcrumb-core";
import { DataroomPicker, type DataroomPickerProps } from "./chat-dataroom-picker";

export type DataroomTabPicker = DataroomPickerProps;

export const RERANK_OPTION_KEYS: { value: RerankLevel; i18nKey: string }[] = [
  { value: "off", i18nKey: "chat.rerankOff" },
  { value: "standard", i18nKey: "chat.rerankStandard" },
  { value: "advanced", i18nKey: "chat.rerankAdvanced" },
];

/** Folder tree needs more room than the flyout's 248px floor. */
const PICKER_PANEL_WIDTH = 340;

/** Air between the trigger's top edge and the picker's bottom edge. */
const PICKER_GAP = 6;

export type ChatComposerTabProps = {
  breadcrumb: DataroomBreadcrumb;
  /** Live `@` mentions in the draft. Zero hides the transient affix. */
  mentionCount: number;
  rerankLevel: RerankLevel;
  onRerankLevelChange: (level: RerankLevel) => void;
  /** Turn the whole dataroom on. Only reachable from the off state. */
  onConnect: () => void;
  /** Turn retrieval off outright, from the hover-✕ on the leading icon. */
  onTurnOff: () => void;
  picker: DataroomTabPicker;
};

export function ChatComposerTab({
  breadcrumb,
  mentionCount,
  rerankLevel,
  onRerankLevelChange,
  onConnect,
  onTurnOff,
  picker,
}: ChatComposerTabProps) {
  const { t } = useTranslation("common");
  // The whole dataroom control - leading icon included - not the label button
  // alone. It is what the picker lines up with (`align="above"` reads its left
  // edge) and what a click inside does not count as "outside". Anchoring the
  // label button instead opened the panel 18px right of the icon. Never the
  // `flex-1` row around it either, which would anchor half the tab.
  const anchorRef = useRef<HTMLSpanElement>(null);
  // The button that opens the picker, which takes focus back when it closes.
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  /**
   * Close and hand focus back to the trigger. The panel is portalled, so
   * unmounting it with focus inside drops focus to `document.body` - the top of
   * the document - for a keyboard user.
   */
  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      // No focus restore: the pointer has already moved focus deliberately.
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      // A search field inside the picker clears itself on the first Escape and marks it handled.
      if (e.key === "Escape" && !e.defaultPrevented) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  const empty = breadcrumb.state === "empty";
  const off = breadcrumb.state === "off";
  const showRerank = !empty && !off;

  // One element per part, not one string: "All files · 2 hidden" is two facts
  // about the scope, and a screen reader (or a test) should be able to reach
  // either without the interpunct glued to it.
  const suffixParts = ((): string[] => {
    const { suffix } = breadcrumb;
    if (!suffix) return [];
    switch (suffix.kind) {
      case "allFiles":
        return [t("chat.dataroom.allFiles")];
      case "allFilesHidden":
        return [
          t("chat.dataroom.allFiles"),
          t("chat.dataroom.hidden", { count: suffix.hidden }),
        ];
      case "fileCount":
        return [t("chat.dataroom.fileCount", { count: suffix.count })];
      default: {
        // Exhaustiveness guard: a new BreadcrumbSuffix variant fails to compile
        // here until it decides its own copy, rather than silently reading as
        // a file count.
        const unhandled: never = suffix;
        throw new Error(`Unhandled dataroom breadcrumb suffix: ${JSON.stringify(unhandled)}`);
      }
    }
  })();

  const segments = collapseSegments(breadcrumb.segments);

  // Tab strip geometry: `-mt-[12px]` hides the top 12px behind the card, so the
  // visible gap above the content is `pt-[20px]` minus that 12 = 8px, matched by
  // `pb-[8px]`. Keep the two in step, or the strip goes back to hugging the
  // card's bottom border with all its air underneath.

  return (
    <div className="mx-[14px] -mt-[12px] flex items-center justify-between gap-[8px] rounded-b-[16px] border border-t-0 border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[12px] pb-[8px] pt-[20px]">
      {/* The clip that stops the breadcrumb painting over the reranking menu
          lives INSIDE each trigger, on the label span, not out here. An
          element's `overflow-hidden` clips its descendants but not its own
          box-shadow, and the two layers of `--shadow-focus` that draw the
          visible ring are outset (`0 0 0 1px` plus a `0 0 6px 1px` glow), so a
          clip at this level would have eaten the focus ring of every control
          below it. This row's height is the breadcrumb trigger's own border
          box, so the ring would be clipped top and bottom. */}
      <div className="flex min-w-0 flex-1 items-center">
        {empty ? (
          <span className="flex min-w-0 items-center gap-[6px] text-small text-[var(--text-muted)]">
            <FolderOpen className="size-[14px] shrink-0" strokeWidth={2} aria-hidden />
            <span className="truncate">{t("chat.dataroom.empty")}</span>
            <Link
              to="/dataroom"
              className="shrink-0 font-medium text-[var(--text-secondary)] underline underline-offset-2"
            >
              {t("chat.dataroom.emptyAction")}
            </Link>
          </span>
        ) : (
          <>
            {off ? (
              // One hover pill over both halves, as in the on state: the label
              // and the chevron are two actions on ONE control, and a pill on
              // each read as two unrelated buttons side by side.
              <span
                ref={anchorRef}
                data-tour="chat-scope"
                className={cn(
                  "flex min-w-0 items-center rounded-[6px] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)]",
                  open && "bg-[var(--bg-tertiary)]",
                )}
              >
                <button
                  type="button"
                  onClick={onConnect}
                  aria-label={t("chat.dataroom.connect")}
                  className="flex h-[24px] min-w-0 items-center gap-[6px] rounded-[6px] pl-[5px] pr-[4px] text-small text-[var(--text-muted)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <FolderOpen className="size-[14px] shrink-0" strokeWidth={2} aria-hidden />
                  {/* Same clip-inside-the-button rule as the scoped trigger, so
                      this control keeps its own focus ring. */}
                  <span className="flex min-w-0 items-center gap-[6px] overflow-hidden">
                    <span className="truncate">{t("chat.dataroom.off")}</span>
                    <span className="shrink-0 font-medium text-[var(--text-secondary)] underline decoration-dashed underline-offset-2">
                      {t("chat.dataroom.connect")}
                    </span>
                  </span>
                </button>
                {/* The only place the label and the chevron differ: the label
                    connects the whole dataroom in one click, the chevron opens
                    the picker so a narrower scope can be chosen instead. */}
                <button
                  ref={triggerRef}
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  aria-label={t("chat.dataroom.openPicker")}
                  // Its own, deeper pill inside the shared one, so the split
                  // between "connect everything" and "choose" stays visible.
                  className="flex size-[24px] shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <ChevronDown className="size-[13px]" strokeWidth={2} aria-hidden />
                </button>
              </span>
            ) : (
              /*
               * ONE trigger button spans the whole control - icon slot, label
               * and chevron - so its hover pill, its open state and its focus
               * ring all enclose the leading icon. They used to live on a
               * label-only button beside a separate icon button, and the focus
               * ring (what Escape leaves behind) drew around "Dataroom · All
               * files" with the folder outside it.
               *
               * The leading icon is still its own button, so retrieval can be
               * turned off in one click - the affordance the deleted tray badge
               * owned. Nested buttons are not legal, so it is a SIBLING laid
               * over the trigger's left padding rather than a child. It comes
               * first in the DOM so Tab meets it where the eye does, and paints
               * on top because it is positioned and the trigger is not.
               *
               * The pill hangs off `group/dataroom` rather than the trigger's
               * own `:hover`, because the pointer over the icon is over the
               * overlay, not the trigger.
               */
              <span ref={anchorRef} data-tour="chat-scope" className="group/dataroom relative flex min-w-0 items-center">
                <button
                  type="button"
                  onClick={onTurnOff}
                  aria-label={t("chat.dataroom.turnOff")}
                  className="group/turnoff absolute inset-y-0 left-0 z-[1] flex w-[24px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  {/* Scoped to this button's own hover, not the pair's: the
                      wrapper's hover pill already says "one control", so
                      morphing the folder into an X from anywhere on the
                      breadcrumb would read as "clicking here deletes". Also
                      swapped on focus, so a keyboard user is not left looking
                      at a folder icon on a control labelled "turn off". */}
                  <FolderOpen
                    className="size-[14px] group-hover/turnoff:hidden group-focus-visible/turnoff:hidden"
                    strokeWidth={2}
                    aria-hidden
                  />
                  <X
                    className="hidden size-[14px] group-hover/turnoff:block group-focus-visible/turnoff:block"
                    strokeWidth={2.4}
                    aria-hidden
                  />
                </button>
                <button
                  ref={triggerRef}
                  type="button"
                  onClick={() => setOpen((v) => !v)}
                  aria-haspopup="dialog"
                  aria-expanded={open}
                  // `pl-[24px]` is the icon slot the overlay sits in: the
                  // 14px icon centred in 24px starts 5px in, and "Dataroom"
                  // starts 5px after it - the same 5px the chevron keeps from
                  // the right edge.
                  className={cn(
                    "flex h-[24px] min-w-0 items-center gap-[4px] rounded-[6px] pl-[24px] pr-[5px] text-small text-[var(--text-secondary)] transition-colors duration-fast ease-out group-hover/dataroom:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                    open && "bg-[var(--bg-tertiary)]",
                  )}
                >
                  {/* The clip box. Holds only the label, so the chevron beside
                      it never disappears and the button's own focus ring, being
                      an outset shadow on an ancestor of this span, is not
                      touched. */}
                  <span className="flex min-w-0 items-center gap-[4px] overflow-hidden">
                    <span className="shrink-0 font-medium">{t("nav.dataroom")}</span>
                    {segments.map((segment, index) => (
                      <span key={`${segment}-${index}`} className="flex min-w-0 items-center gap-[4px]">
                        <ChevronRight
                          className="size-[12px] shrink-0 text-[var(--text-muted)]"
                          strokeWidth={2}
                          aria-hidden
                        />
                        <span
                          className={cn(
                            "font-normal",
                            index === segments.length - 1 ? "truncate" : "shrink-0",
                          )}
                        >
                          {segment}
                        </span>
                      </span>
                    ))}
                    {/* Shrinkable, with the text truncating: with no segments -
                        the "Dataroom - All files" default - this suffix is the
                        only thing in the label that can give, so without it the
                        clip chops mid-word instead of degrading to an ellipsis. */}
                    {suffixParts.map((part, index) => (
                      <span
                        key={`${part}-${index}`}
                        className="flex min-w-0 items-center gap-[4px] font-normal text-[var(--text-muted)]"
                      >
                        <span className="shrink-0" aria-hidden>{"·"}</span>
                        <span className="truncate">{part}</span>
                      </span>
                    ))}
                  </span>
                  <span className="sr-only">{t("chat.dataroom.openPicker")}</span>
                  <ChevronDown
                    className="size-[13px] shrink-0 text-[var(--text-muted)]"
                    strokeWidth={2}
                    aria-hidden
                  />
                </button>
              </span>
            )}

            {mentionCount > 0 && (
              <span className="ml-[8px] shrink-0 text-small font-normal text-[var(--text-secondary)]">
                {t("chat.dataroom.mentioned", { count: mentionCount })}
              </span>
            )}
          </>
        )}

        {!empty && (
          <Flyout
            anchorRef={anchorRef}
            panelRef={panelRef}
            open={open}
            /*
             * Upward, not `align="top"`. This tab sits at the bottom of the
             * window, and "top" places the panel beside the trigger and then,
             * on overflow, pins it 8px off the viewport bottom - so the tree
             * hung off the bottom of the screen instead of opening from the
             * control. "above" puts the panel's bottom edge on the trigger's
             * top edge and clamps its height to the room actually available.
             */
            align="above"
            gap={PICKER_GAP}
            width={PICKER_PANEL_WIDTH}
            role="dialog"
            label={t("chat.dataroom.openPicker")}
          >
            {/* Mounted only while open, so its search box and drill path start
                fresh on every visit with no reset effect to keep in step. */}
            <DataroomPicker {...picker} />
          </Flyout>
        )}
      </div>

      {showRerank && (
        <Menu>
          {/* No aria-label: it would REPLACE the visible content, so a screen
              reader would hear "Reranking" and never the level it is currently
              set to. Named from its own content instead, exactly as the
              breadcrumb on the other side of this tab is. */}
          <MenuTrigger className="flex h-[24px] shrink-0 items-center gap-[4px] rounded-[6px] px-[6px] text-small text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] data-[state=open]:bg-[var(--bg-tertiary)]">
            <ArrowDownWideNarrow className="size-[14px] shrink-0" strokeWidth={2} aria-hidden />
            <span className="font-medium">{t("chat.reranking")}</span>
            {/* Same "label - detail" grammar the breadcrumb uses opposite,
                with the interpunct hidden from AT so the accessible name is
                "Reranking Standard" rather than a read-out of punctuation. */}
            <span className="flex shrink-0 items-center gap-[4px] font-normal">
              <span aria-hidden>{"\u00b7"}</span>
              <span>
                {t(RERANK_OPTION_KEYS.find((o) => o.value === rerankLevel)?.i18nKey ?? "chat.rerankOff")}
              </span>
            </span>
            <ChevronDown className="size-[13px] shrink-0" strokeWidth={2} aria-hidden />
          </MenuTrigger>
          <MenuContent align="end" side="top">
            <MenuRadioGroup
              value={rerankLevel}
              onValueChange={(value) => {
                const option = RERANK_OPTION_KEYS.find((o) => o.value === value);
                if (option && option.value !== rerankLevel) onRerankLevelChange(option.value);
              }}
            >
              {RERANK_OPTION_KEYS.map((option) => (
                <MenuRadioItem key={option.value} value={option.value}>
                  {t(option.i18nKey)}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      )}
    </div>
  );
}
