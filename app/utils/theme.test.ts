import { describe, expect, it } from "vitest";

import {
  parseThemePref,
  resolveTheme,
  THEME_INIT_SCRIPT,
  THEME_PREFS,
} from "./theme";

describe("parseThemePref", () => {
  it.each(THEME_PREFS)("accepts %s", (pref) => {
    expect(parseThemePref(pref)).toBe(pref);
  });

  it.each(["", "DARK", "auto", "darkk", 0, null, undefined, {}, ["dark"]])(
    "rejects %j",
    (raw) => {
      expect(parseThemePref(raw)).toBeNull();
    },
  );
});

describe("resolveTheme", () => {
  it("keeps explicit prefs regardless of the OS theme", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("light", false)).toBe("light");
    expect(resolveTheme("dark", true)).toBe("dark");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("follows the OS theme for system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("boot script", () => {
  it("boot script only ever sets dark; light stays the unattributed default", () => {
    expect(THEME_INIT_SCRIPT).toContain("prefers-color-scheme: dark");
    expect(THEME_INIT_SCRIPT).toContain('dataset.theme="dark"');
    expect(THEME_INIT_SCRIPT).not.toContain('"light"');
  });
});
