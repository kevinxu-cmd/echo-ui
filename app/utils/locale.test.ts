import { describe, expect, it } from "vitest";

import {
  LOCALE_PREFS,
  localeFromTimezone,
  parseLocalePref,
} from "./locale";

describe("parseLocalePref", () => {
  it.each(LOCALE_PREFS)("accepts %s", (pref) => {
    expect(parseLocalePref(pref)).toBe(pref);
  });

  it.each(["", "EN", "zh-tw", "zh_TW", "ja", 0, null, undefined, {}, ["en"]])(
    "rejects %j",
    (raw) => {
      expect(parseLocalePref(raw)).toBeNull();
    },
  );
});

describe("localeFromTimezone", () => {
  it.each([
    ["Asia/Taipei", "zh-TW"],
    ["Asia/Hong_Kong", "en"],
    ["Asia/Shanghai", "en"],
    ["America/New_York", "en"],
  ])("%s -> %s", (zone, locale) => {
    expect(localeFromTimezone(zone)).toBe(locale);
  });
});
