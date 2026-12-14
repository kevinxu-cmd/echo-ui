/**
 * The reader's saved panel layout as an observable module store.
 *
 * Module state rather than component state for the same reasons as
 * `~/lib/nav-order-store`: the canvas and the Run screen each mount their own
 * drawer, and both have to agree on its width and on how every panel kind is
 * arranged.
 *
 * The value lives in a cookie (see `~/lib/panel-layout`). The root loader reads
 * it and hands it down through `PanelLayoutServerContext`, which is the
 * server snapshot: the server renders the reader's arrangement, hydration sees
 * the same one, and nothing moves once the page is interactive.
 */
import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

import {
  EMPTY_PANEL_LAYOUT,
  PALETTE_DEFAULT_WIDTH_PX,
  PANEL_DEFAULT_WIDTH_PX,
  PANEL_LAYOUT_COOKIE,
  panelLayoutCookie,
  parsePanelLayout,
  SIDEBAR_DEFAULT_WIDTH_PX,
  type PanelLayout,
  type PanelSectionsLayout,
} from "~/lib/panel-layout";
import { readRawCookie } from "~/lib/raw-cookie";

/** Provided by the root route with the layout its loader read from the request. */
export const PanelLayoutServerContext = createContext<PanelLayout>(EMPTY_PANEL_LAYOUT);

type Listener = () => void;

const listeners = new Set<Listener>();

let cachedRaw: string | null | undefined;
let snapshot: PanelLayout = EMPTY_PANEL_LAYOUT;

function getSnapshot(): PanelLayout {
  // Re-parsed only when the cookie text changes, so the snapshot keeps its
  // identity between renders as `useSyncExternalStore` requires.
  const raw = readRawCookie(document.cookie, PANEL_LAYOUT_COOKIE);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    snapshot = parsePanelLayout(raw);
  }
  return snapshot;
}

function notify(): void {
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  // Cookies raise no change event, so a tab picks up another tab's arrangement
  // when the reader comes back to it.
  if (listeners.size === 1) document.addEventListener("visibilitychange", notify);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) document.removeEventListener("visibilitychange", notify);
  };
}

function update(change: (current: PanelLayout) => PanelLayout): void {
  const current = getSnapshot();
  const next = change(current);
  if (next === current) return;
  document.cookie = panelLayoutCookie(next, window.location.protocol === "https:");
  notify();
}

export function usePanelLayout(): PanelLayout {
  const server = useContext(PanelLayoutServerContext);
  return useSyncExternalStore(subscribe, getSnapshot, () => server);
}

/** The drawer width the reader saved, before it is clamped to the window. */
export function usePanelWidth(): number {
  return usePanelLayout().width ?? PANEL_DEFAULT_WIDTH_PX;
}

const NO_SECTIONS: PanelSectionsLayout = Object.freeze({ order: Object.freeze([]), collapsed: Object.freeze([]) });

/** One panel kind's saved sections, plus the setter that replaces them. */
export function usePanelSections(panelId: string): [PanelSectionsLayout, (next: PanelSectionsLayout) => void] {
  const layout = usePanelLayout();
  const set = useCallback(
    (next: PanelSectionsLayout) =>
      update((current) => ({ ...current, panels: { ...current.panels, [panelId]: next } })),
    [panelId],
  );
  return [layout.panels[panelId] ?? NO_SECTIONS, set];
}

/** Persist the drawer width the reader dragged to; `null` goes back to the default. */
export function setPanelWidth(width: number | null): void {
  update((current) => (current.width === width ? current : { ...current, width }));
}

/** The app nav sidebar width the reader saved. */
export function useSidebarWidth(): number {
  return usePanelLayout().sidebarWidth ?? SIDEBAR_DEFAULT_WIDTH_PX;
}

/** Persist the sidebar width the reader dragged to; `null` goes back to the default. */
export function setSidebarWidth(width: number | null): void {
  update((current) => (current.sidebarWidth === width ? current : { ...current, sidebarWidth: width }));
}

/** The workflow palette width the reader saved. */
export function usePaletteWidth(): number {
  return usePanelLayout().paletteWidth ?? PALETTE_DEFAULT_WIDTH_PX;
}

/** Persist the palette width the reader dragged to; `null` goes back to the default. */
export function setPaletteWidth(width: number | null): void {
  update((current) => (current.paletteWidth === width ? current : { ...current, paletteWidth: width }));
}

/** Test seam: drop the cookie and the cached snapshot. */
export function clearPanelLayoutForTests(): void {
  document.cookie = `${PANEL_LAYOUT_COOKIE}=; Path=/; Max-Age=0`;
  cachedRaw = undefined;
  snapshot = EMPTY_PANEL_LAYOUT;
}
