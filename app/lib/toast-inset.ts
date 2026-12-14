import { useEffect, type RefObject } from "react";

/**
 * Keeps the toast stack clear of an open side panel: the toaster sits `--toast-inset-right`
 * further from the right edge, so a toast never covers the panel's footer actions.
 */
export const TOAST_INSET_VAR = "--toast-inset-right";

const insets = new Map<symbol, number>();

function apply() {
  const widest = Math.max(0, ...insets.values());
  const root = document.documentElement.style;
  if (widest > 0) root.setProperty(TOAST_INSET_VAR, `${widest}px`);
  else root.removeProperty(TOAST_INSET_VAR);
}

/**
 * How far the panel's resting left edge is from the viewport's right edge. Measured from the
 * containing block, not the panel's own box, so the slide-in transform does not skew it.
 */
export function panelInset(panel: HTMLElement, viewportWidth: number): number {
  const parentRight = panel.offsetParent?.getBoundingClientRect().right ?? viewportWidth;
  return Math.max(0, Math.round(viewportWidth - (parentRight - panel.offsetWidth)));
}

export function useToastInset(ref: RefObject<HTMLElement | null>, open: boolean) {
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const key = Symbol("toast-inset");
    const measure = () => {
      insets.set(key, panelInset(panel, window.innerWidth));
      apply();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      insets.delete(key);
      apply();
    };
  }, [ref, open]);
}
