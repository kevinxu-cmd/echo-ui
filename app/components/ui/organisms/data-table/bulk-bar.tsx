import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { BulkAction } from "./types";
import { useScrollParentRect } from "./use-scroll-parent-rect";
import { Portal } from "~/components/ui/atoms/portal";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "~/components/ui/molecules/menu";
import { cn } from "~/utils/cn";

/** A bulk action that asks for a value first ("Change role" -> Admin, Member) through a menu. */
export type BulkMenuAction = {
  label: string;
  icon?: ReactNode;
  /** Heading over the options, e.g. "Set role to". */
  menuLabel?: string;
  options: { value: string; label: ReactNode }[];
  onSelect: (keys: string[], value: string) => void;
};

export type BulkBarAction = BulkAction | BulkMenuAction;

const ACTION_CLASS =
  "flex items-center gap-1.5 rounded-[8px] px-2.5 py-1 font-medium transition-colors duration-fast ease-out hover:bg-[color-mix(in_srgb,var(--text-inverse)_12%,transparent)] data-[state=open]:bg-[color-mix(in_srgb,var(--text-inverse)_12%,transparent)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

// Red mixed toward the inverse ink, so it holds its contrast on the inverse surface in both themes.
const DESTRUCTIVE_CLASS = "text-[color-mix(in_srgb,var(--accent-red)_80%,var(--text-inverse))]";

/** The open dialog `inPlaceRef` sits in, if any. */
function useDialogHost(inPlaceRef: RefObject<HTMLElement | null>) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setHost(inPlaceRef.current?.closest<HTMLElement>('[role="dialog"]') ?? null);
  }, [inPlaceRef]);
  return host;
}

/**
 * The scroll viewport's bottom-centre, re-based onto `host`: a dialog panel is
 * transformed, so a `position: fixed` child resolves against the panel's
 * padding box rather than the viewport.
 */
function placeInHost(anchor: HTMLElement, host: HTMLElement): CSSProperties {
  let scroller = anchor.parentElement;
  while (scroller && scroller !== host && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) {
    scroller = scroller.parentElement;
  }
  const viewport = (scroller ?? host).getBoundingClientRect();
  const box = host.getBoundingClientRect();
  return {
    left: viewport.left - box.left - host.clientLeft,
    width: viewport.width,
    bottom: box.top + host.clientTop + host.clientHeight - viewport.bottom + 16,
  };
}

/**
 * Floating action bar for a table's current selection.
 *
 * Rendered through a portal, positioned with `position: fixed` against the
 * nearest scrolling ancestor of the spot it is rendered in (see
 * `useScrollParentRect`) - the table's actual visible viewport, bottom-center.
 * That spot is measured from the bar's own in-place jump button rather than a
 * ref on the table: a parent's ref is not attached yet when a child's layout
 * effect first runs, so a table ref read on mount comes back empty.
 * This is not a cosmetic choice: every `DataTable` consumer that uses
 * `bulkActions` also wraps the table in a `ScrollFade`, whose edge-fade mask
 * applies to its *entire painted subtree*, position:sticky/fixed descendants
 * included. A bar rendered inside that subtree - however it's positioned -
 * gets washed out by the mask whenever the list isn't scrolled to the
 * literal bottom. Portaling out of that subtree is the only way to keep the
 * bar fully opaque at every scroll position; it also happens to make the
 * "track the visible viewport, not the (potentially very tall) scrolled
 * content" positioning simpler, since it no longer needs `position: sticky`
 * at all.
 *
 * Inside a dialog the portal lands in the dialog panel instead of
 * `document.body`: a Radix modal makes everything outside it inert (no
 * pointer events, no focus, and a press there dismisses the dialog), so a bar
 * on `<body>` would be visible and dead. In the panel it is clickable,
 * reachable by Tab, and still clear of any mask inside the panel.
 *
 * The portal has a cost: it puts the toolbar's DOM node at the end of its
 * host, far from its logical place in the tab order (right after the table).
 * A visually-hidden "jump to bulk actions" button renders in-place (not
 * portaled - it's the first child below, right where `BulkBar` is invoked in
 * `DataTable`'s own tree) to restore a sane keyboard path: it never steals
 * focus on its own, but a keyboard user who reaches it can jump straight into
 * the toolbar, and Escape / Shift+Tab from the toolbar's first control sends
 * focus straight back - a short round trip instead of a trip through the rest
 * of the page.
 *
 * Stays mounted at count 0 so the opacity/translate transition can run in
 * both directions (see `WorkflowEditorPanel`'s closed drawer for the same
 * pattern), but while hidden both the jump button and the toolbar are taken
 * out of the tab order and hidden from assistive tech with `inert` +
 * `aria-hidden` - otherwise a keyboard user tabbing through a selectable
 * table with no selection would land on invisible action buttons.
 */
export function BulkBar({
  count,
  keys,
  actions,
  onClear,
}: {
  count: number;
  keys: string[];
  actions: BulkBarAction[];
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const hidden = count === 0;
  // Renders in place, inside the table, so it finds the table's scroller and dialog.
  const jumpRef = useRef<HTMLButtonElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  const rect = useScrollParentRect(jumpRef);
  const host = useDialogHost(jumpRef);
  const [hostStyle, setHostStyle] = useState<CSSProperties | null>(null);

  // Measured as the bar appears, so a dialog's entrance scale never skews it.
  useLayoutEffect(() => {
    const anchor = jumpRef.current;
    if (!host || !anchor || hidden) return;
    const measure = () => setHostStyle(placeInHost(anchor, host));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [host, hidden]);

  // Radix closes a dialog on an Escape it hears on `document` in the capture
  // phase, before the toolbar's own handler. Marking the key handled first
  // keeps Escape in the toolbar a step back to the jump button, as outside a dialog.
  useEffect(() => {
    if (!host || hidden) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && toolbarRef.current?.contains(event.target as Node)) event.preventDefault();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [host, hidden]);

  const wrapperStyle: CSSProperties = host
    ? (hostStyle ?? { left: 0, width: "100%", bottom: "1rem" })
    : rect
      ? { left: rect.left, width: rect.width, bottom: `calc(100vh - ${rect.bottom}px + 1rem)` }
      : { left: 0, width: "100%", bottom: "1rem" };

  function handleToolbarKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      jumpRef.current?.focus();
      return;
    }
    if (event.key === "Tab" && event.shiftKey) {
      const firstControl = toolbarRef.current?.querySelector("button");
      // Backing out of the toolbar's first control (or straight off the
      // toolbar itself, when focus landed there via the jump button and
      // never moved) goes back to the jump button - not wherever document
      // order happens to put the previous tab stop after a portal.
      if (event.target === toolbarRef.current || event.target === firstControl) {
        event.preventDefault();
        jumpRef.current?.focus();
      }
    }
  }

  const bar = (
    <div className="pointer-events-none fixed z-dock flex justify-center" style={wrapperStyle}>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label={t("ui.bulkBar.label")}
        aria-hidden={hidden}
        inert={hidden || undefined}
        tabIndex={-1}
        onKeyDown={handleToolbarKeyDown}
        className={cn(
          "pointer-events-none flex translate-y-2 items-center gap-1 rounded-[12px] bg-[var(--bg-inverse)] py-1.5 pl-3 pr-1.5 text-small text-[var(--text-inverse)] opacity-0 shadow-elevation-2 transition-[opacity,transform] duration-base ease-out motion-reduce:transition-none focus:outline-none",
          !hidden && "pointer-events-auto translate-y-0 opacity-100",
        )}
      >
        <span className="mr-2 whitespace-nowrap font-medium tabular-nums">{t("common.nSelected", { count })}</span>
        {actions.map((action) =>
          "options" in action ? (
            <Menu key={action.label}>
              <MenuTrigger className={ACTION_CLASS}>
                {action.icon}
                {action.label}
                <ChevronDown aria-hidden className="size-3.5 shrink-0 opacity-70" strokeWidth={2} />
              </MenuTrigger>
              <MenuContent align="center" side="top">
                {action.menuLabel ? <MenuLabel>{action.menuLabel}</MenuLabel> : null}
                {action.options.map((option) => (
                  <MenuItem key={option.value} onSelect={() => action.onSelect(keys, option.value)}>
                    {option.label}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
          ) : (
            <button
              key={action.label}
              type="button"
              onClick={() => action.onAction(keys)}
              className={cn(ACTION_CLASS, action.destructive && DESTRUCTIVE_CLASS)}
            >
              {action.icon}
              {action.label}
            </button>
          ),
        )}
        <button
          type="button"
          aria-label={t("ui.bulkBar.clear")}
          onClick={onClear}
          className="grid size-7 place-items-center rounded-[8px] opacity-70 transition-opacity duration-fast ease-out hover:opacity-100 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={jumpRef}
        type="button"
        aria-hidden={hidden}
        inert={hidden || undefined}
        onClick={() => toolbarRef.current?.focus()}
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-[8px] focus:bg-[var(--bg-inverse)] focus:px-3 focus:py-1.5 focus:text-small focus:font-medium focus:text-[var(--text-inverse)] focus:shadow-elevation-2 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        {t("ui.bulkBar.jump", { count })}
      </button>
      {host ? createPortal(bar, host) : <Portal>{bar}</Portal>}
    </>
  );
}
