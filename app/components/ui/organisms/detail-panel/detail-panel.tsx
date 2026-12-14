import type { KeyboardEvent as ReactKeyboardEvent, ReactNode, RefObject } from "react";
import { useEffect, useId, useRef } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

import { ScrollFade } from "~/components/scroll-fade";
import { WORKFLOW_DRAWER_ELEVATION_CLASS } from "~/components/workflow/drawer-chrome";
import { useDialogFocus } from "~/lib/use-dialog-focus";
import { useToastInset } from "~/lib/toast-inset";
import { cn } from "~/utils/cn";

type DetailPanelNav = {
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
};

type DetailPanelHeader = {
  kind?: ReactNode;
  onBack?: () => void;
  title?: string;
  meta?: string;
  nav?: DetailPanelNav;
  openHref?: string;
  actions?: ReactNode;
};

type DetailPanelProps = {
  mode?: "overlay" | "sheet";
  open: boolean;
  onClose: () => void;
  header: DetailPanelHeader;
  tabs?: { items: string[]; active: string; onChange: (tab: string) => void };
  footer?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  widthClass?: string;
  zClass?: string;
  hideClose?: boolean;
  /** The panel floats over a page rather than docking beside a canvas, so it takes the stronger shadow. */
  raised?: boolean;
  asideRef?: RefObject<HTMLElement | null>;
  ariaLabel?: string;
};

const ICON_BUTTON_CLASS =
  "grid size-7 place-items-center rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

function NavButton({
  label,
  enabled,
  onClick,
  children,
}: {
  label: string;
  enabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={!enabled || undefined}
      onClick={enabled ? onClick : undefined}
      className={cn(
        ICON_BUTTON_CLASS,
        !enabled &&
          "cursor-not-allowed text-[var(--text-disabled)] hover:bg-transparent hover:text-[var(--text-disabled)]",
      )}
    >
      {children}
    </button>
  );
}

/**
 * A panel on the right edge of its container that shows the details of one
 * item, such as a round of a chat or a step of a run, while the list it came
 * from stays in view.
 *
 * The header holds the item's title and a meta line, with optional Previous
 * and Next buttons for stepping through the list, a link to the item's own
 * page, and a Close button. Below it come optional tabs, the body, and an
 * optional footer. Build the body from `PanelSection`s, and use
 * `KeyValueList` for rows of labeled values.
 *
 * The panel positions itself against its nearest positioned ancestor, so put
 * it inside a `relative` container that clips it. Escape closes it. The
 * default `overlay` mode leaves the page behind it usable; `sheet` moves
 * focus into the panel and keeps it there, as a dialog does.
 */
export function DetailPanel({
  mode = "overlay",
  open,
  onClose,
  header,
  tabs,
  footer,
  children,
  scroll = true,
  widthClass = "w-[min(360px,calc(100vw-120px))]",
  zClass = "z-dock",
  hideClose = false,
  raised = false,
  asideRef,
  ariaLabel,
}: DetailPanelProps) {
  const { t } = useTranslation("common");
  const panelRef = useRef<HTMLElement | null>(null);
  const tabsId = useId();
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const setPanelRef = (el: HTMLElement | null) => {
    panelRef.current = el;
    if (asideRef) asideRef.current = el;
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (hideClose) return;
      if (event.defaultPrevented) return;
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, hideClose, onClose]);

  useDialogFocus(mode === "sheet" && open, panelRef);
  useToastInset(panelRef, open);

  const tabId = (index: number) => `${tabsId}-tab-${index}`;
  const tabPanelId = `${tabsId}-panel`;
  const activeTabIndex = tabs ? Math.max(tabs.items.indexOf(tabs.active), 0) : -1;

  const onTabListKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!tabs) return;
    const count = tabs.items.length;
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (activeTabIndex + 1) % count;
    else if (event.key === "ArrowLeft") next = (activeTabIndex - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    if (next === null) return;
    event.preventDefault();
    tabs.onChange(tabs.items[next]!);
    tabListRef.current?.querySelector<HTMLElement>(`#${CSS.escape(tabId(next))}`)?.focus();
  };

  return (
    <>
      {mode === "sheet" && open ? (
        <div className="absolute inset-0 bg-[var(--overlay)]" onMouseDown={onClose} />
      ) : null}
      <aside
        ref={setPanelRef}
        role={mode === "sheet" ? "dialog" : undefined}
        aria-modal={mode === "sheet" ? true : undefined}
        className={cn(
          "absolute inset-y-0 right-0 flex flex-col overflow-hidden rounded-[12px] bg-[var(--bg-primary)]",
          widthClass,
          zClass,
          WORKFLOW_DRAWER_ELEVATION_CLASS,
          raised && "shadow-drawer-raised",
          "transition-[translate,opacity] ease-out motion-reduce:transition-none",
          open
            ? "translate-x-0 opacity-100 duration-slow"
            : "pointer-events-none translate-x-full opacity-0 duration-base",
        )}
        aria-label={ariaLabel ?? "Detail panel"}
        aria-hidden={!open}
        inert={!open || undefined}
      >
        <div className="flex h-12 min-h-12 shrink-0 items-center gap-2 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] pl-3 pr-2 shadow-bevel-strong">
          {header.onBack ? (
            <button type="button" onClick={header.onBack} aria-label="Back" className={ICON_BUTTON_CLASS}>
              <ChevronLeft className="size-4" strokeWidth={2} aria-hidden />
            </button>
          ) : header.kind !== undefined ? (
            <div className="grid size-7 shrink-0 place-items-center rounded-[8px] bg-[var(--bg-tertiary)] text-[var(--text-secondary)]">
              {header.kind}
            </div>
          ) : null}

          {header.title ? (
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">{header.title}</span>
              {header.meta ? (
                <span className="truncate text-[11px] text-[var(--text-muted)]">{header.meta}</span>
              ) : null}
            </div>
          ) : null}

          <div className="ml-auto flex shrink-0 items-center gap-1">
            {header.nav ? (
              <>
                <NavButton
                  label={t("common.previous", "Previous")}
                  enabled={header.nav.hasPrev}
                  onClick={header.nav.onPrev}
                >
                  <ChevronLeft className="size-4" strokeWidth={2} aria-hidden />
                </NavButton>
                <NavButton
                  label={t("common.next", "Next")}
                  enabled={header.nav.hasNext}
                  onClick={header.nav.onNext}
                >
                  <ChevronRight className="size-4" strokeWidth={2} aria-hidden />
                </NavButton>
              </>
            ) : null}
            {header.openHref ? (
              <Link to={header.openHref} aria-label="Open full page" className={ICON_BUTTON_CLASS}>
                <ExternalLink className="size-4" strokeWidth={2} aria-hidden />
              </Link>
            ) : null}
            {header.actions}
            {!hideClose ? (
              <button type="button" onClick={onClose} aria-label="Close" className={ICON_BUTTON_CLASS}>
                <X className="size-4" strokeWidth={2} aria-hidden />
              </button>
            ) : null}
          </div>
        </div>

        {tabs ? (
          <div
            ref={tabListRef}
            role="tablist"
            onKeyDown={onTabListKeyDown}
            className="flex items-center gap-1 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3"
          >
            {tabs.items.map((item, index) => {
              const active = index === activeTabIndex;
              return (
                <button
                  key={item}
                  id={tabId(index)}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls={tabPanelId}
                  tabIndex={active ? 0 : -1}
                  onClick={() => tabs.onChange(item)}
                  className={cn(
                    "rounded-[4px] px-2 pb-2 pt-1.5 text-small font-medium text-[var(--text-muted)] outline-none focus-visible:shadow-[var(--shadow-focus)]",
                    active && "-mb-px border-b-2 border-[var(--text-primary)] text-[var(--text-primary)]",
                  )}
                >
                  {item}
                </button>
              );
            })}
          </div>
        ) : null}

        {scroll !== false ? (
          <ScrollFade
            role={tabs ? "tabpanel" : undefined}
            id={tabs ? tabPanelId : undefined}
            aria-labelledby={tabs ? tabId(activeTabIndex) : undefined}
            className="flex min-h-0 flex-1 flex-col overflow-y-auto"
          >
            {children}
          </ScrollFade>
        ) : (
          <div
            role={tabs ? "tabpanel" : undefined}
            id={tabs ? tabPanelId : undefined}
            aria-labelledby={tabs ? tabId(activeTabIndex) : undefined}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            {children}
          </div>
        )}

        {footer ? (
          <div className="flex shrink-0 items-center gap-2 border-t border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-2.5">
            {footer}
          </div>
        ) : null}
      </aside>
    </>
  );
}
