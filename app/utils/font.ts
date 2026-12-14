/**
 * Body-font preference logic - pure, DOM-light, vitest-covered.
 *
 * English locales offer DM Sans / Geist.
 * Chinese locale (zh-TW) offers Noto Sans CJK / LXGW WenKai.
 *
 * The body stack re-points on `:root[data-font=…]` (app.css); the
 * unattributed default per locale group is DM Sans (en) or Noto Sans CJK (zh).
 */

import type { LocalePref } from "~/utils/locale";

export const FONT_PREFS = ["dm-sans", "geist", "noto-sans-cjk", "lxgw-wenkai"] as const;
export type FontPref = (typeof FONT_PREFS)[number];

export const DEFAULT_FONT_PREF: FontPref = "dm-sans";
export const DEFAULT_CJK_FONT_PREF: FontPref = "noto-sans-cjk";

export const EN_FONT_PREFS: FontPref[] = ["dm-sans", "geist"];
export const CJK_FONT_PREFS: FontPref[] = ["noto-sans-cjk", "lxgw-wenkai"];

export function defaultFontForLocale(locale: LocalePref): FontPref {
  return locale.startsWith("zh") ? DEFAULT_CJK_FONT_PREF : DEFAULT_FONT_PREF;
}

export function fontPrefsForLocale(locale: LocalePref): FontPref[] {
  return locale.startsWith("zh") ? CJK_FONT_PREFS : EN_FONT_PREFS;
}

/**
 * The body font a locale actually renders for a stored preference, mirroring
 * the app.css cascade: each locale renders only its own set, so a preference
 * from the other set (or none) falls back to the locale's default. zh-TW with
 * no cookie renders Noto Sans TC, not the global DM Sans default.
 */
export function bodyFontFor(locale: LocalePref, pref: FontPref): FontPref {
  return fontPrefsForLocale(locale).includes(pref) ? pref : defaultFontForLocale(locale);
}

/**
 * The file each body font draws its regular (450) text from: the one file
 * worth preloading. font.test.ts checks every entry against app.css.
 */
export const BODY_FONT_FILES: Record<FontPref, { family: string; href: string }> = {
  "dm-sans": { family: "DM Sans", href: "/fonts/dm-sans-variable.woff2" },
  geist: { family: "Geist", href: "/fonts/geist-variable.woff2" },
  "noto-sans-cjk": { family: "Noto Sans TC", href: "/fonts/NotoSansTC-Variable.woff2" },
  "lxgw-wenkai": { family: "LXGW WenKai", href: "/fonts/LXGWWenKai-Regular.woff2" },
};

export function parseFontPref(raw: unknown): FontPref | null {
  return typeof raw === "string" && (FONT_PREFS as readonly string[]).includes(raw)
    ? (raw as FontPref)
    : null;
}

/** Sets or clears `data-font` on the given root element (normally `<html>`). */
export function applyFontPref(root: HTMLElement, pref: FontPref): void {
  if (pref === DEFAULT_FONT_PREF || pref === DEFAULT_CJK_FONT_PREF) {
    delete root.dataset.font;
  } else {
    root.dataset.font = pref;
  }
}
