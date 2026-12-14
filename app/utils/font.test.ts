import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { BODY_FONT_FILES, bodyFontFor, FONT_PREFS, parseFontPref, type FontPref } from "./font";
import type { LocalePref } from "./locale";

describe("parseFontPref", () => {
  it.each(FONT_PREFS)("accepts %s", (pref) => {
    expect(parseFontPref(pref)).toBe(pref);
  });

  it.each(["", "GEIST", "dm sans", "geistt", "inter", 0, null, undefined, {}, ["geist"]])(
    "rejects %j",
    (raw) => {
      expect(parseFontPref(raw)).toBeNull();
    },
  );
});

describe("bodyFontFor", () => {
  // What app.css renders: zh-TW re-points the body at Noto Sans TC and only
  // honours data-font="lxgw-wenkai"; every other locale only honours geist.
  it.each<[LocalePref, FontPref, FontPref]>([
    ["en", "dm-sans", "dm-sans"],
    ["en", "geist", "geist"],
    ["en", "noto-sans-cjk", "dm-sans"],
    ["en", "lxgw-wenkai", "dm-sans"],
    ["zh-TW", "dm-sans", "noto-sans-cjk"],
    ["zh-TW", "geist", "noto-sans-cjk"],
    ["zh-TW", "noto-sans-cjk", "noto-sans-cjk"],
    ["zh-TW", "lxgw-wenkai", "lxgw-wenkai"],
  ])("%s with %s renders %s", (locale, pref, rendered) => {
    expect(bodyFontFor(locale, pref)).toBe(rendered);
  });
});

describe("font files", () => {
  const css = readFileSync(path.resolve(__dirname, "../app.css"), "utf8");
  const publicDir = path.resolve(__dirname, "../../public");
  const faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(([, body]) => {
    const [min, max = min] = body.match(/font-weight:\s*([\d ]+);/)![1].trim().split(/\s+/).map(Number);
    return {
      family: body.match(/font-family:\s*"([^"]+)"/)![1],
      min,
      max,
      src: body.match(/url\("([^"]+)"\)/)![1],
    };
  });

  // Neue Regrade is commercially licensed, so this repository leaves it out
  // (see public/fonts/README.md); every other face must ship.
  const UNSHIPPED = new Set(["/fonts/neue-regrade-variable.ttf"]);

  it("ships every file an @font-face rule points at", () => {
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) {
      if (!UNSHIPPED.has(face.src)) expect(existsSync(path.join(publicDir, face.src)), face.src).toBe(true);
    }
  });

  it.each(FONT_PREFS)("preloads the file %s draws its 450 regular text from", (pref) => {
    const { family, href } = BODY_FONT_FILES[pref];
    const regular = faces.filter((face) => face.family === family && face.min <= 450 && 450 <= face.max);
    expect(regular.map((face) => face.src)).toEqual([href]);
  });
});
