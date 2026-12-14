import { useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

/**
 * Where an overlay (tooltip, menu, popover, select, hover card, dialog, toast) portals. In element
 * fullscreen (the workflow canvas) nothing outside the fullscreen element is painted, so while one
 * is up overlays go inside it; otherwise undefined, which is Radix's default of <body>.
 */
export function useOverlayContainer(): HTMLElement | undefined {
  return useSyncExternalStore(
    subscribeFullscreen,
    () => (document.fullscreenElement as HTMLElement | null) ?? undefined,
    () => undefined,
  );
}

/**
 * Renders children into a fresh host on <body>, so an overlay escapes any transformed or
 * clipping ancestor (a scaled dialog panel traps `position: fixed` descendants).
 *
 * Client-only: it renders nothing on the server and on the hydrating render, then mounts.
 * The host is created in an effect, not in a useState initializer, so the first client render
 * matches the server HTML and React 19 hydration does not fail.
 */
export function Portal({ children }: { children: ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    setEl(host);
    return () => {
      document.body.removeChild(host);
    };
  }, []);

  if (!el) return null;
  return createPortal(children, el);
}
