export const LOCALE_PREFS = ["en", "zh-TW"] as const;
export type LocalePref = (typeof LOCALE_PREFS)[number];
export const DEFAULT_LOCALE: LocalePref = "en";

export function parseLocalePref(raw: unknown): LocalePref | null {
  return typeof raw === "string" && (LOCALE_PREFS as readonly string[]).includes(raw)
    ? (raw as LocalePref)
    : null;
}

const TZ_LOCALE_MAP: Record<string, LocalePref> = {
  "Asia/Taipei": "zh-TW",
};

export function localeFromTimezone(tz: string): LocalePref {
  return TZ_LOCALE_MAP[tz] ?? DEFAULT_LOCALE;
}
