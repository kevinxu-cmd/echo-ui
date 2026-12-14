import { useEffect } from "react";
import type { RefObject } from "react";

/**
 * Dialog focus contract for hand-rolled dialogs (panels that set
 * `role="dialog" aria-modal="true"` without Radix). Radix-based dialogs (the
 * Modal organism) already get this from Dialog.Content's internal FocusScope;
 * this hook provides the same contract where Radix's portal/scroll-lock
 * behavior would be a regression (e.g. container-scoped drawers):
 *
 * - on open, moves focus to the panel's first tabbable element (or the panel
 *   itself, which should carry `tabIndex={-1}` as the fallback target);
 * - traps Tab / Shift+Tab inside the panel, wrapping at either end and
 *   recapturing focus if it has escaped the panel;
 * - on close/unmount, restores focus to the element focused before opening
 *   (e.g. the row that opened the dialog), if it is still in the document.
 *
 * Escape handling and scroll locking stay with the caller.
 *
 * Usage:
 *   const panelRef = useRef<HTMLDivElement>(null);
 *   useDialogFocus(open, panelRef);
 *   <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true">...</div>
 */

const TABBABLE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "textarea",
  "[tabindex]",
].join(", ");

/** Tabbable descendants of `container`, in document order. */
export function getTabbableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR),
  ).filter(
    (el) =>
      el.tabIndex >= 0 &&
      !el.hasAttribute("disabled") &&
      !(el instanceof HTMLInputElement && el.type === "hidden") &&
      el.closest("[inert]") == null,
  );
}

/**
 * Where a Tab keypress must move focus to stay trapped in the dialog, or
 * `null` when the browser's default in-panel move is already correct.
 *
 * - No tabbables: park focus on the panel itself.
 * - Focus outside the panel (or on a non-tabbable inside it, e.g. the panel):
 *   recapture to the first (Tab) or last (Shift+Tab) tabbable.
 * - Focus on the last tabbable + Tab, or the first + Shift+Tab: wrap around.
 */
export function resolveTabTrapTarget(
  tabbables: HTMLElement[],
  active: Element | null,
  shiftKey: boolean,
  panel: HTMLElement,
): HTMLElement | null {
  if (tabbables.length === 0) return panel;
  const first = tabbables[0]!;
  const last = tabbables[tabbables.length - 1]!;
  const index = active instanceof HTMLElement ? tabbables.indexOf(active) : -1;
  if (index === -1) return shiftKey ? last : first;
  if (shiftKey && index === 0) return last;
  if (!shiftKey && index === tabbables.length - 1) return first;
  return null;
}

export function useDialogFocus(
  active: boolean,
  panelRef: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!active) return;
    const panel = panelRef.current;
    if (panel == null) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    (getTabbableElements(panel)[0] ?? panel).focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const target = resolveTabTrapTarget(
        getTabbableElements(panel),
        document.activeElement,
        event.shiftKey,
        panel,
      );
      if (target != null) {
        event.preventDefault();
        target.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previouslyFocused != null && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [active, panelRef]);
}
