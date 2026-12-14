/**
 * The contrast guard for the category ink.
 *
 * The word that names a listing's department is set in `categoryInk`, an
 * OKLCH re-sit of the category token at one lightness and chroma per theme,
 * and it sits on the family gradient of whichever card it lands on. Nothing
 * in CSS holds that word to a contrast floor, and the figures the palette was
 * derived against in app.css were measured by hand once and never again. This
 * file re-measures them on every run.
 *
 * It evaluates the real strings `cardArt` emits - the gradient, the glow and
 * the ink - against the real token values in app.css, in both themes, and
 * fails if any of the ten hues drops under 4.5:1 on any stop of any family
 * gradient. Retune `--category-ink-l` or `--category-ink-c`, add a family, or
 * move an accent, and this is what tells you whether the label still reads.
 *
 * The colour maths is written out here rather than pulled from a library: the
 * app depends on none, and the four conversions involved (sRGB, linear, OKLab,
 * OKLCH) are short and well specified.
 */

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { cardArt, CARD_ART_FAMILIES, FAMILY_GRADIENTS, gradientIndexFor } from "./card-art";
import { CARD_CATEGORIES } from "./card-category";

/** WCAG 2 minimum for text under 18pt regular. */
const FLOOR = 4.5;

/**
 * Where the label sits, and what the art paints there.
 *
 * The label is the eyebrow over the name in the card's caption block: on the
 * narrowest column it starts 66px into a 280px card and runs from 14.5px to
 * 28.5px down a 64px band. Four layers sit under it, and each one's alpha
 * varies across that box, so the model takes each layer at the alpha it has
 * where it does the ink the most harm. A layer that only helps - lightening
 * the ground under a dark ink, darkening it under a light one - is taken at
 * its weakest, never dropped, because it is really there.
 *
 * Glow. A radial bloom at the bottom-left corner, 90% by 135%, with stops at
 * 0/30/58% of the radius and gone at 78%. Its colour sits between the two
 * themes' grounds, so it darkens the light banner and lightens the dark one,
 * and hurts in both. At the eyebrow's bottom-left corner it is 49% of the
 * radius out, where the alpha is about a quarter of the peak.
 */
const GLOW_SHARE_UNDER_LABEL = 0.25;

/**
 * Highlight. White at 14% centred at 22% 8%, gone at 62% of a 120% by 90%
 * radius. The eyebrow's nearest point is straight below the centre, 17% of the
 * radius out, where it is about 10% white. It lightens the ground, so it
 * hurts a light ink and helps a dark one: full strength in dark, and at the
 * far corner of the eyebrow in light it has faded to nothing.
 */
const HIGHLIGHT_ALPHA_UNDER_LABEL: Record<Theme, number> = { light: 0, dark: 0.1 };

/**
 * Scrim. `--bg-primary` at 42% over the bottom 60% of the band, fading to
 * nothing at the top. It pulls the ground toward the page surface, which
 * helps the ink in both themes, so it is taken at its weakest point under the
 * label: the eyebrow's top edge, 77% of the way up, where it is 24%.
 */
const SCRIM_ALPHA_UNDER_LABEL = 0.24;

// --- colour maths -----------------------------------------------------------

type Rgb = readonly [number, number, number];
type Lab = readonly [number, number, number];

function hexToRgb(hex: string): Rgb {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (match == null) throw new Error(`Not a 6-digit hex colour: ${hex}`);
  const value = Number.parseInt(match[1], 16);
  return [((value >> 16) & 0xff) / 255, ((value >> 8) & 0xff) / 255, (value & 0xff) / 255];
}

function toLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function toGamma(channel: number): number {
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
}

/** Björn Ottosson's OKLab, from linear sRGB. */
function rgbToLab(rgb: Rgb): Lab {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Back to gamma-encoded sRGB. Channels may land outside [0, 1]; see `inGamut`. */
function labToRgb([L, a, b]: Lab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

function inGamut(rgb: Rgb): boolean {
  return rgb.every((channel) => channel >= -1e-6 && channel <= 1 + 1e-6);
}

function hueOf([, a, b]: Lab): number {
  const hue = (Math.atan2(b, a) * 180) / Math.PI;
  return hue < 0 ? hue + 360 : hue;
}

function lchToLab(L: number, C: number, h: number): Lab {
  const radians = (h * Math.PI) / 180;
  return [L, C * Math.cos(radians), C * Math.sin(radians)];
}

/**
 * `oklch()` with a chroma the display cannot show is gamut-mapped by CSS, and
 * the mapping keeps L and h and reduces C until the colour fits. The same
 * search here, so the ink a browser paints is the ink that gets measured.
 */
function oklchToRgb(L: number, C: number, h: number): Rgb {
  let low = 0;
  let high = C;
  let best = labToRgb(lchToLab(L, 0, h));
  if (inGamut(labToRgb(lchToLab(L, C, h)))) return labToRgb(lchToLab(L, C, h));
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    const candidate = labToRgb(lchToLab(L, mid, h));
    if (inGamut(candidate)) {
      best = candidate;
      low = mid;
    } else {
      high = mid;
    }
  }
  return best.map((channel) => Math.min(1, Math.max(0, channel))) as unknown as Rgb;
}

function mixLab(a: Lab, b: Lab, share: number): Lab {
  return [0, 1, 2].map((i) => a[i] * share + b[i] * (1 - share)) as unknown as Lab;
}

/** A translucent layer over an opaque ground, composited the way a browser does it. */
function over(top: Rgb, alpha: number, ground: Rgb): Rgb {
  return [0, 1, 2].map((i) => top[i] * alpha + ground[i] * (1 - alpha)) as unknown as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * A `linear-gradient(in oklch ...)` sampled along its run. The polar path
 * takes the shorter hue arc, which is what CSS does by default; lightness and
 * chroma go straight.
 */
function sampleOklch(from: Lab, to: Lab, t: number): Lab {
  const [L1, a1, b1] = from;
  const [L2, a2, b2] = to;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  let h1 = hueOf(from);
  let h2 = hueOf(to);
  if (h2 - h1 > 180) h1 += 360;
  else if (h1 - h2 > 180) h2 += 360;
  return lchToLab(L1 + (L2 - L1) * t, C1 + (C2 - C1) * t, h1 + (h2 - h1) * t);
}

// --- app.css ----------------------------------------------------------------

type Theme = "light" | "dark";

/**
 * The token values each theme resolves, read from app.css itself so the guard
 * measures what ships. Dark only overrides some tokens - the accents are the
 * same in both themes - so the dark map is layered over the light one.
 */
function readTokens(): Record<Theme, Map<string, string>> {
  const css = readFileSync(path.resolve(__dirname, "../app.css"), "utf8");
  const block = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    if (start < 0) throw new Error(`No ${selector} block in app.css`);
    const end = css.indexOf("\n}", start);
    return css.slice(start, end);
  };
  const parse = (source: string) => {
    const map = new Map<string, string>();
    for (const match of source.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)) map.set(match[1], match[2].trim());
    return map;
  };
  const light = parse(block(":root"));
  const dark = new Map([...light, ...parse(block(':root[data-theme="dark"]'))]);
  return { light, dark };
}

const TOKENS = readTokens();

/** Resolve a token to a hex colour, following `var()` aliases. */
function colourToken(theme: Theme, name: string): Rgb {
  const value = TOKENS[theme].get(name);
  if (value == null) throw new Error(`No ${name} in the ${theme} theme`);
  const alias = /^var\((--[\w-]+)\)$/.exec(value);
  return alias ? colourToken(theme, alias[1]) : hexToRgb(value);
}

function numberToken(theme: Theme, name: string): number {
  const value = TOKENS[theme].get(name);
  if (value == null) throw new Error(`No ${name} in the ${theme} theme`);
  return Number(value);
}

// --- evaluating what cardArt emits -----------------------------------------

/** `color-mix(in oklab, var(--x) P%, var(--y))`, as an opaque colour. */
function evalMix(theme: Theme, mix: string): Lab {
  const match = /^color-mix\(in oklab, var\((--[\w-]+)\) (\d+)%, var\((--[\w-]+)\)\)$/.exec(mix);
  if (match == null) throw new Error(`Unexpected mix: ${mix}`);
  return mixLab(
    rgbToLab(colourToken(theme, match[1])),
    rgbToLab(colourToken(theme, match[3])),
    Number(match[2]) / 100,
  );
}

/** `oklch(from var(--token) var(--pair-l) var(--pair-c) h)`, as painted. */
function evalResat(theme: Theme, resat: string): Rgb {
  const match = /^oklch\(from var\((--[\w-]+)\) var\((--[\w-]+)\) var\((--[\w-]+)\) h\)$/.exec(resat);
  if (match == null) throw new Error(`Unexpected re-sit: ${resat}`);
  return oklchToRgb(
    numberToken(theme, match[2]),
    numberToken(theme, match[3]),
    hueOf(rgbToLab(colourToken(theme, match[1]))),
  );
}

/** The two mixes a family gradient runs between, in emission order. */
function gradientStops(theme: Theme, backgroundImage: string): [Lab, Lab] {
  const mixes = [
    ...backgroundImage.matchAll(/color-mix\(in oklab, var\(--[\w-]+\) \d+%, var\(--[\w-]+\)\)/g),
  ].map((m) => m[0]);
  if (mixes.length !== 2) throw new Error(`Expected two stops in ${backgroundImage}`);
  return [evalMix(theme, mixes[0]), evalMix(theme, mixes[1])];
}

/** The glow's colour and peak alpha, from the first stop it emits. */
function glowPeak(theme: Theme, streakImage: string): { colour: Rgb; alpha: number } {
  const match =
    /color-mix\(in oklab, (oklch\(from var\(--[\w-]+\) var\(--[\w-]+\) var\(--[\w-]+\) h\)) (\d+(?:\.\d+)?)%, transparent\) 0%/.exec(
      streakImage,
    );
  if (match == null) throw new Error(`Unexpected glow: ${streakImage}`);
  return { colour: evalResat(theme, match[1]), alpha: Number(match[2]) / 100 };
}

/**
 * Every ground the label can sit on for one gradient: five samples along the
 * run, each built up in the card's own layer order - gradient, highlight,
 * glow, scrim - at the alphas each layer has under the label.
 */
function groundsUnderLabel(theme: Theme, art: ReturnType<typeof cardArt>): Rgb[] {
  const [from, to] = gradientStops(theme, art.backgroundImage);
  const glow = glowPeak(theme, art.streakImage!);
  const white: Rgb = [1, 1, 1];
  const surface = colourToken(theme, "--bg-primary");
  return [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const stop = oklchToRgb(...labToLch(sampleOklch(from, to, t)));
    const highlighted = over(white, HIGHLIGHT_ALPHA_UNDER_LABEL[theme], stop);
    const lit = over(glow.colour, glow.alpha * GLOW_SHARE_UNDER_LABEL, highlighted);
    return over(surface, SCRIM_ALPHA_UNDER_LABEL, lit);
  });
}

function labToLch(lab: Lab): [number, number, number] {
  return [lab[0], Math.hypot(lab[1], lab[2]), hueOf(lab)];
}

// --- the guard --------------------------------------------------------------

describe("category ink contrast", () => {
  for (const theme of ["light", "dark"] as const) {
    describe(`${theme} theme`, () => {
      for (const family of CARD_ART_FAMILIES) {
        for (const [index] of FAMILY_GRADIENTS[family].entries()) {
          it(`clears ${FLOOR}:1 for every category on ${family} variant ${index}`, () => {
            // An id that hashes onto this variant, found rather than assumed,
            // so the test tracks the gradient list and not a lucky id.
            let id = "";
            for (let i = 0; i < 5000 && id === ""; i += 1) {
              if (gradientIndexFor(`probe-${i}`, family) === index) id = `probe-${i}`;
            }
            expect(id).not.toBe("");

            const worst: Record<string, number> = {};
            for (const category of CARD_CATEGORIES) {
              const art = cardArt(id, family, "art", category);
              const ink = evalResat(theme, art.categoryInk!);
              worst[category] = Math.min(
                ...groundsUnderLabel(theme, art).map((ground) => contrast(ink, ground)),
              );
            }
            // One assertion over the whole table, so a failure names every
            // hue's margin rather than the first that dipped: retuning the
            // pair is a trade across all ten, and the report has to show it.
            const table = Object.entries(worst)
              .sort(([, a], [, b]) => a - b)
              .map(([category, ratio]) => `${category} ${ratio.toFixed(2)}`)
              .join(", ");
            expect(
              Math.min(...Object.values(worst)),
              `${family}[${index}] in ${theme}: ${table}`,
            ).toBeGreaterThanOrEqual(FLOOR);
          });
        }
      }
    });
  }
});
