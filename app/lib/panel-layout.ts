/**
 * The reader's arrangement of the workflow side panels, as data.
 *
 * Each panel kind (workflow overview, run overview, each node inspector) owns a
 * fixed list of section keys in the order the app ships them. A saved layout
 * records only what the reader changed: the order they dragged the sections
 * into, which ones they collapsed, and how wide they pulled the drawer. The
 * panel stays the authority on which sections exist, so a release that adds or
 * drops a section never has to migrate anything stored here.
 *
 * Pure so the rules can be tested without a DOM; `~/lib/panel-layout-store` is
 * the part that talks to the cookie.
 *
 * A cookie rather than `localStorage` because the server has to know it: the
 * drawer's width decides where the canvas frames the graph on its first
 * layout, and a panel that rendered the shipped arrangement and then re-sorted
 * itself after hydration would jump on every load. The browser writes it; the
 * root loader reads it (`readPanelLayoutCookie`).
 */
import { readRawCookie } from "~/lib/raw-cookie";

export const PANEL_LAYOUT_COOKIE = "echo_panel_layout";

/** Bumped only on a shape change; anything stored under another version is ignored. */
export const PANEL_LAYOUT_VERSION = 1;

export type PanelSectionsLayout = {
  readonly order: readonly string[];
  readonly collapsed: readonly string[];
};

export type PanelLayout = {
  readonly panels: Readonly<Record<string, PanelSectionsLayout>>;
  /** Drawer width the reader dragged to; `null` is the shipped default. */
  readonly width: number | null;
  /** App nav sidebar width the reader dragged to; `null` is the shipped default. */
  readonly sidebarWidth: number | null;
  /** Workflow palette (left drawer) width the reader dragged to; `null` is the shipped default. */
  readonly paletteWidth: number | null;
};

export const EMPTY_PANEL_LAYOUT: PanelLayout = Object.freeze({
  panels: Object.freeze({}),
  width: null,
  sidebarWidth: null,
  paletteWidth: null,
});

/**
 * The order to render a panel's sections in.
 *
 * Saved keys the panel no longer ships are dropped. A key the panel ships but
 * the saved order has never seen lands straight after the key it follows in
 * the defaults, so a new section appears where the design puts it relative to
 * its neighbour rather than at the end.
 */
export function resolveSectionOrder(
  defaults: readonly string[],
  saved: readonly string[] | undefined,
): string[] {
  if (!saved || saved.length === 0) return defaults.slice();
  const known = new Set(defaults);
  const order: string[] = [];
  for (const key of saved) if (known.has(key) && !order.includes(key)) order.push(key);
  defaults.forEach((key, index) => {
    if (order.includes(key)) return;
    let at = 0;
    for (let i = index - 1; i >= 0; i -= 1) {
      const previous = order.indexOf(defaults[i]);
      if (previous >= 0) {
        at = previous + 1;
        break;
      }
    }
    order.splice(at, 0, key);
  });
  return order;
}

/**
 * Write a reorder of the sections currently on screen back into the full order.
 *
 * Sections a panel is not showing right now (no last run, no error) keep the
 * slots they hold; the visible ones are dealt back into the slots the visible
 * ones held, in their new order. That keeps a hidden section beside the
 * neighbours it was arranged next to for when it comes back.
 */
export function applyVisibleOrder(full: readonly string[], visibleNext: readonly string[]): string[] {
  const visible = new Set(visibleNext);
  const queue = visibleNext.slice();
  return full.map((key) => (visible.has(key) ? (queue.shift() ?? key) : key));
}

export function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((key, i) => key === b[i]);
}

function stringList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === "string");
}

export function parsePanelLayout(raw: string | null | undefined): PanelLayout {
  if (!raw) return EMPTY_PANEL_LAYOUT;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_PANEL_LAYOUT;
  }
  if (typeof parsed !== "object" || parsed === null) return EMPTY_PANEL_LAYOUT;
  const record = parsed as {
    v?: unknown;
    panels?: unknown;
    width?: unknown;
    sidebarWidth?: unknown;
    paletteWidth?: unknown;
  };
  if (record.v !== PANEL_LAYOUT_VERSION) return EMPTY_PANEL_LAYOUT;
  const panels: Record<string, PanelSectionsLayout> = {};
  if (typeof record.panels === "object" && record.panels !== null) {
    for (const [id, value] of Object.entries(record.panels as Record<string, unknown>)) {
      if (typeof value !== "object" || value === null) continue;
      const entry = value as { order?: unknown; collapsed?: unknown };
      panels[id] = { order: stringList(entry.order) ?? [], collapsed: stringList(entry.collapsed) ?? [] };
    }
  }
  return {
    panels,
    width: finiteOrNull(record.width),
    sidebarWidth: finiteOrNull(record.sidebarWidth),
    paletteWidth: finiteOrNull(record.paletteWidth),
  };
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function serializePanelLayout(layout: PanelLayout): string {
  return JSON.stringify({
    v: PANEL_LAYOUT_VERSION,
    panels: layout.panels,
    width: layout.width,
    sidebarWidth: layout.sidebarWidth,
    paletteWidth: layout.paletteWidth,
  });
}

/** The saved layout, from a request's `Cookie` header or from `document.cookie`. */
export function readPanelLayoutCookie(header: string | null): PanelLayout {
  return parsePanelLayout(readRawCookie(header, PANEL_LAYOUT_COOKIE));
}

/** The `document.cookie` assignment that saves `layout` for a year. */
export function panelLayoutCookie(layout: PanelLayout, secure: boolean): string {
  const value = encodeURIComponent(serializePanelLayout(layout));
  return `${PANEL_LAYOUT_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/* ---------------------------------------------------------------- drawer width */

/** The narrowest the drawer goes: its header row still holds the page's actions at their normal size. */
export const PANEL_MIN_WIDTH_PX = 260;
/** The drawer's shipped width. */
export const PANEL_DEFAULT_WIDTH_PX = 336;
/** Clearance the drawer keeps from the element it must not cover (the Canvas / Eval / Run switch). */
export const PANEL_BOUNDARY_GAP_PX = 8;
/** The app nav sidebar's narrowest (below it, the sidebar collapses), shipped and widest widths. */
export const SIDEBAR_MIN_WIDTH_PX = 200;
export const SIDEBAR_DEFAULT_WIDTH_PX = 236;
export const SIDEBAR_MAX_WIDTH_PX = 400;
/** The workflow palette's narrowest, shipped and widest widths. */
export const PALETTE_MIN_WIDTH_PX = 200;
export const PALETTE_DEFAULT_WIDTH_PX = 232;
export const PALETTE_MAX_WIDTH_PX = 400;
/** The icon rail the sidebar collapses to, by its toggle or by dragging it under the minimum. */
export const SIDEBAR_COLLAPSED_WIDTH_PX = 48;

/**
 * The widest the drawer may be inside a container: half the container, and
 * never closer than `PANEL_BOUNDARY_GAP_PX` to the boundary element's right
 * edge when the page has one. Never below the minimum width - on a window too
 * narrow for both, the drawer keeps that.
 */
export function maxPanelWidth(
  container: { width: number; right: number },
  boundary: { right: number } | null,
): number {
  const half = container.width / 2;
  const limit = boundary ? Math.min(half, container.right - boundary.right - PANEL_BOUNDARY_GAP_PX) : half;
  return Math.max(PANEL_MIN_WIDTH_PX, Math.floor(limit));
}

export function clampPanelWidth(width: number, max: number): number {
  return Math.round(Math.min(Math.max(width, PANEL_MIN_WIDTH_PX), max));
}
