/**
 * Theme preference logic — pure, DOM-light, vitest-covered.
 *
 * The Echo palette flips on `:root[data-theme="dark"]` (app.css); light is the
 * unattributed default. A preference of "system" defers to the OS via
 * `prefers-color-scheme` and must track live changes.
 */

export const THEME_PREFS = ["light", "dark", "system"] as const;
export type ThemePref = (typeof THEME_PREFS)[number];
export type ResolvedTheme = "light" | "dark";

export const DEFAULT_THEME_PREF: ThemePref = "light";

export const SYSTEM_DARK_QUERY = "(prefers-color-scheme: dark)";

export function parseThemePref(raw: unknown): ThemePref | null {
  return typeof raw === "string" && (THEME_PREFS as readonly string[]).includes(raw)
    ? (raw as ThemePref)
    : null;
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): ResolvedTheme {
  if (pref === "system") return systemDark ? "dark" : "light";
  return pref;
}

/** Sets or clears `data-theme` on the given root element (normally `<html>`). */
export function applyResolvedTheme(root: HTMLElement, theme: ResolvedTheme): void {
  if (theme === "dark") {
    root.dataset.theme = "dark";
  } else {
    delete root.dataset.theme;
  }
}

/**
 * Inline boot script rendered in <head> ONLY when the cookie says "system":
 * the server cannot know the OS theme, so this resolves it before first paint
 * to avoid a light flash for system-dark users.
 */
export const THEME_INIT_SCRIPT = `if(window.matchMedia("${SYSTEM_DARK_QUERY}").matches)document.documentElement.dataset.theme="dark";`;
