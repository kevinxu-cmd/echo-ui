import assert from "node:assert/strict";
import { test } from "node:test";

import { buildTokens, extractFontFaces } from "./tokens.mjs";

const CSS = `
@import "tailwindcss";

/* Tokens live in :root and the @theme inline block below; see :root[data-font="geist"]. */

@font-face {
  font-family: "Geist";
  src: url("/fonts/geist-variable.woff2") format("woff2-variations");
  font-weight: 100 900;
}
@font-face {
  font-family: "LXGW WenKai";
  src: url("/fonts/LXGWWenKai-Regular.ttf") format("truetype");
}

:root {
  /* Surfaces */
  --bg-primary: #ffffff;
  /* The page behind cards; a touch warmer than white so cards lift. */
  --bg-secondary: #fbfbfa;
  --bg-accent: var(--accent-orange);
  /* Accent */
  --accent-orange: #f97316;
  --space-4: 4px;
  --space-8: 8px;
  --stroke-border: 1px;
  --sidebar-width: 224px;
  --font-heading: "Neue Regrade", sans-serif;
}

:root[data-theme="dark"] {
  --bg-primary: #111314;
  --accent-orange: #fb923c;
}

@theme inline {
  --text-body: 14px;
  --text-body--line-height: 20px;
  --text-body--letter-spacing: var(--tracking-body);
  --tracking-body: -0.01em;
  --radius-md: 8px;
  --shadow-elevation-1: 0 1px 2px rgb(0 0 0 / 0.06);
  --font-sans: var(--font-heading);
  --font-weight-medium: 500;
}

@theme {
  --duration-fast: 120ms;
  --ease-out: cubic-bezier(0.2, 0, 0, 1);
}
`;

test("groups colors by their heading comment and keeps rationale notes", () => {
  const { colors } = buildTokens(CSS);
  assert.deepEqual(
    colors.map((g) => [g.group, g.tokens.map((t) => t.name)]),
    [
      ["Surfaces", ["--bg-primary", "--bg-secondary", "--bg-accent"]],
      ["Accent", ["--accent-orange"]],
    ],
  );
  const secondary = colors[0].tokens[1];
  assert.equal(secondary.note, "The page behind cards; a touch warmer than white so cards lift.");
});

test("resolves var() chains separately for light and dark", () => {
  const [surfaces] = buildTokens(CSS).colors;
  const primary = surfaces.tokens[0];
  assert.deepEqual([primary.light, primary.dark, primary.overriddenInDark], ["#ffffff", "#111314", true]);
  const accent = surfaces.tokens[2];
  assert.deepEqual([accent.light, accent.dark, accent.raw], ["#f97316", "#fb923c", "var(--accent-orange)"]);
  assert.equal(accent.overriddenInDark, false);
});

test("collects lengths into spacing, strokes, and layout", () => {
  const tokens = buildTokens(CSS);
  assert.deepEqual(tokens.spacing.map((t) => [t.name, t.value]), [["--space-4", "4px"], ["--space-8", "8px"]]);
  assert.deepEqual(tokens.strokes.map((t) => [t.name, t.value]), [["--stroke-border", "1px"]]);
  assert.deepEqual(tokens.layout.map((t) => [t.name, t.value]), [["--sidebar-width", "224px"]]);
});

test("builds the type scale without treating sub-properties as steps", () => {
  assert.deepEqual(buildTokens(CSS).typography, [
    {
      name: "body",
      utility: "text-body",
      size: "14px",
      lineHeight: "20px",
      letterSpacing: "-0.01em",
      fontWeight: null,
      // --tracking-body pairs with --font-body, which this stylesheet lacks.
      family: null,
      note: null,
    },
  ]);
});

test("sets each type step in the font its tracking token is named for", () => {
  const { typography } = buildTokens(`
    @theme inline {
      --font-heading: "Neue Regrade", sans-serif;
      --font-body: "DM Sans", sans-serif;
      --tracking-heading: -0.5px;
      --text-h1: 52px;
      --text-h1--letter-spacing: var(--tracking-heading);
      --text-body: 14px;
      --text-body--letter-spacing: var(--tracking-body);
      --text-code: 13px;
      --text-code--letter-spacing: var(--tracking-mono);
      --text-plain: 12px;
    }
  `);
  assert.deepEqual(
    typography.map((t) => [t.name, t.family]),
    [
      ["h1", "--font-heading"],
      // Paired by name even while --tracking-body itself is unset.
      ["body", "--font-body"],
      // No --font-mono token to pair with.
      ["code", null],
      ["plain", null],
    ],
  );
});

test("reads theme scales with utilities and resolved values", () => {
  const tokens = buildTokens(CSS);
  assert.deepEqual(tokens.radius.map((t) => [t.utility, t.value]), [["rounded-md", "8px"]]);
  assert.deepEqual(tokens.shadows.map((t) => t.utility), ["shadow-elevation-1"]);
  assert.deepEqual(tokens.fonts.map((t) => [t.utility, t.value]), [["font-sans", '"Neue Regrade", sans-serif']]);
  assert.deepEqual(tokens.weights.map((t) => [t.utility, t.value]), [["font-medium", "500"]]);
  assert.deepEqual(tokens.tracking.map((t) => [t.utility, t.value]), [["tracking-body", "-0.01em"]]);
  assert.deepEqual(tokens.motion.map((t) => t.name), ["--duration-fast", "--ease-out"]);
});

test("resolves self-referencing theme values to root values instead of looping", () => {
  const selfRefCSS = `
    :root {
      --font-body: "DM Sans", sans-serif;
      --radius-md: 8px;
    }
    @theme inline {
      --font-body: var(--font-body);
      --radius-md: var(--radius-md);
    }
  `;
  const tokens = buildTokens(selfRefCSS);
  // --font-body should resolve to the root value, not var(--font-body)
  const fontBody = tokens.fonts.find((t) => t.name === "--font-body");
  assert.equal(fontBody?.value, '"DM Sans", sans-serif', "font-body resolves to root value");
  // --radius-md should resolve to the root value, not var(--radius-md)
  const radiusMd = tokens.radius.find((t) => t.name === "--radius-md");
  assert.equal(radiusMd?.value, "8px", "radius-md resolves to root value");
});

test("a comment after a declaration on the same line annotates that declaration", () => {
  const { motion } = buildTokens(`
    @theme {
      /* Motion - micro-interaction scale */
      --duration-fast: 120ms; /* color shifts */
      --duration-base: 180ms; /* hover, press */
      --ease-standard: cubic-bezier(0.2, 0, 0, 1);
      /* Panel entrance. */
      --animate-panel: panel 120ms both;
      --ease-in: cubic-bezier(0.4, 0, 1, 1); --ease-in-out: cubic-bezier(0.4, 0, 0.2, 1); /* only the second */
    }
  `);
  assert.deepEqual(
    motion.map((t) => [t.name, t.note]),
    [
      ["--duration-fast", "color shifts"],
      ["--duration-base", "hover, press"],
      ["--ease-standard", null],
      ["--animate-panel", "Panel entrance."],
      // Two declarations on one line: the comment belongs to the one it follows.
      ["--ease-in", null],
      ["--ease-in-out", "only the second"],
    ],
  );
});

test("an undefined var() without a fallback leaves the property unset", () => {
  const { typography, tracking } = buildTokens(`
    @theme inline {
      --tracking-heading: -0.5px;
      /* --tracking-body: -0.01em; */
      --tracking-mono: -0.04em;
      --text-h1: 52px;
      --text-h1--letter-spacing: var(--tracking-heading);
      --text-body: 14px;
      --text-body--letter-spacing: var(--tracking-body);
      --text-small: 12px;
      --text-small--letter-spacing: var(--tracking-body, 0.01em);
    }
  `);
  assert.deepEqual(
    typography.map((t) => [t.name, t.letterSpacing]),
    [
      ["h1", "-0.5px"],
      ["body", null],
      ["small", "0.01em"],
    ],
  );
  // The commented-out declaration is source, not a note on the next token.
  assert.deepEqual(
    tracking.map((t) => [t.name, t.note]),
    [
      ["--tracking-heading", null],
      ["--tracking-mono", null],
    ],
  );
});

test("a short label, with or without an arrow, is a group heading; prose stays a note", () => {
  const tokens = buildTokens(`
    :root {
      /* Border colors -> border-default / -subtle */
      --border-default: #e5e5e5;
      /* Text */
      --text-primary: #0b0f1a;
      /* Brand. A second axis that sits beside the accents. */
      --brand: #6366f1;
    }
    @theme inline {
      /* Radius → rounded-sm / -md / -lg / -xl */
      --radius-sm: 6px;
      /* Typography scale → text-h1..h7, text-body (paired font-size + line-height) */
      --text-h1: 52px;
      /* Letter spacing → tracking-heading. Edit the value here to retune the app. */
      --tracking-heading: -0.5px;
    }
  `);
  assert.deepEqual(
    tokens.colors.map((g) => [g.group, g.tokens.map((t) => [t.name, t.note])]),
    [
      ["Border colors", [["--border-default", null]]],
      ["Text", [["--text-primary", null], ["--brand", "Brand. A second axis that sits beside the accents."]]],
    ],
  );
  assert.equal(tokens.radius[0].note, null);
  assert.equal(tokens.typography[0].note, null);
  assert.equal(tokens.tracking[0].note, "Letter spacing → tracking-heading. Edit the value here to retune the app.");
});

test("a /*! comment is a record kept in the stylesheet, never a heading or a note", () => {
  const { colors } = buildTokens(`
    :root {
      /* Category */
      /* Category. A second color axis, beside the accents. */
      /*! How the hues were derived: the worst adjacent pair measures 0.027 in OKLab. */
      --category-sales: #3a9a5b;
      /*! Measurements */
      --category-support: #2f9c9a;
      --category-data: #2b93b6; /*! 0.030 on the library banner */
    }
  `);
  assert.deepEqual(
    colors.map((g) => [g.group, g.tokens.map((t) => [t.name, t.note])]),
    [["Category", [["--category-sales", "Category. A second color axis, beside the accents."], ["--category-support", null], ["--category-data", null]]]],
  );
});

test("a theme scale token carries its dark value when dark mode changes it", () => {
  const { shadows, radius } = buildTokens(`
    :root {
      --ink: rgba(0, 0, 0, 0.1);
      --shadow-card: 0 1px 2px var(--ink);
      --radius-md: 8px;
    }
    :root[data-theme="dark"] {
      --ink: rgba(255, 255, 255, 0.08);
    }
    @theme inline {
      --shadow-card: var(--shadow-card);
      --radius-md: var(--radius-md);
    }
  `);
  assert.deepEqual(
    shadows.map((t) => [t.value, t.dark]),
    [["0 1px 2px rgba(0, 0, 0, 0.1)", "0 1px 2px rgba(255, 255, 255, 0.08)"]],
  );
  assert.equal(radius[0].dark, null, "a token dark mode leaves alone has no separate dark value");
});

test("carries no timestamp or source path", () => {
  const json = JSON.stringify(buildTokens(CSS));
  assert.doesNotMatch(json, /generatedAt|apps\/|remix/i);
});

test("rewrites Latin font faces for the docs and drops the CJK ones", () => {
  const faces = extractFontFaces(CSS, "/components/embed/fonts/");
  assert.match(faces, /font-family: "Geist"/);
  assert.match(faces, /url\("\/components\/embed\/fonts\/geist-variable\.woff2"\)/);
  assert.doesNotMatch(faces, /LXGW/);
});

test("reads every category from the app's real stylesheet", async () => {
  const { readFileSync } = await import("node:fs");
  const { dirname, join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const here = dirname(fileURLToPath(import.meta.url));
  const appCss = readFileSync(join(here, "../../../app/app.css"), "utf8");
  const result = buildTokens(appCss);

  // Every key should be a non-empty array
  const categories = ["colors", "typography", "spacing", "strokes", "layout", "radius", "shadows", "fonts", "weights", "tracking", "motion"];
  for (const cat of categories) {
    assert.ok(Array.isArray(result[cat]), `${cat} is an array`);
    assert.ok(result[cat].length > 0, `${cat} is non-empty`);
  }

  // Colors include --bg-primary with hex light value and different dark value
  const bgPrimaryGroup = result.colors.find((g) => g.tokens.some((t) => t.name === "--bg-primary"));
  assert.ok(bgPrimaryGroup, "colors include --bg-primary");
  const bgPrimary = bgPrimaryGroup.tokens.find((t) => t.name === "--bg-primary");
  assert.match(bgPrimary.light, /^#/, "--bg-primary light is hex");
  assert.notEqual(bgPrimary.light, bgPrimary.dark, "--bg-primary has different dark value");

  // Typography includes body and contains no name with --
  const bodyTypography = result.typography.find((t) => t.name === "body");
  assert.ok(bodyTypography, "typography includes body");
  for (const t of result.typography) {
    assert.doesNotMatch(t.name, /--/, "typography name does not contain --");
  }

  // Spacing includes --space-16 with value 16px
  const space16 = result.spacing.find((t) => t.name === "--space-16");
  assert.ok(space16, "spacing includes --space-16");
  assert.equal(space16.value, "16px", "--space-16 value is 16px");

  // No source paths in the output
  const json = JSON.stringify(result);
  assert.doesNotMatch(json, /remix|apps\//i, "no source paths in output");

  // The category hues' derivation record stays in the stylesheet
  assert.match(appCss, /\/\*! Derivation record for the category hues/);
  assert.doesNotMatch(json, /Derivation record|OKLab|MARKETPLACE_DOMAINS/, "the derivation record is not published");
  const people = result.colors.flatMap((g) => g.tokens).find((t) => t.name === "--category-people");
  assert.match(people.note, /^Category\. A second color axis/, "--category-people keeps its short note");

  // Color group names include Background, Text, Border, and Accent
  const colorGroupNames = result.colors.map((g) => g.group);
  assert.ok(colorGroupNames.includes("Background"), "color groups include Background");
  assert.ok(colorGroupNames.includes("Text"), "color groups include Text");
  assert.ok(colorGroupNames.includes("Border"), "color groups include Border");
  assert.ok(colorGroupNames.includes("Accent"), "color groups include Accent");

  // No border token is in the Text group
  const textGroup = result.colors.find((g) => g.group === "Text");
  if (textGroup) {
    const borderTokensInText = textGroup.tokens.filter((t) => t.name.startsWith("--border-"));
    assert.equal(borderTokensInText.length, 0, "no border tokens in Text group");
  }

  // Layout contains no --radius- entry and does include --sidebar-width
  const radiusInLayout = result.layout.filter((t) => t.name.startsWith("--radius-"));
  assert.equal(radiusInLayout.length, 0, "layout contains no --radius- entries");
  const sidebarWidth = result.layout.find((t) => t.name === "--sidebar-width");
  assert.ok(sidebarWidth, "layout includes --sidebar-width");

  // Every font value is a real font family, not a var() reference
  for (const font of result.fonts) {
    assert.ok(!font.value.startsWith("var("), `font ${font.name} value does not start with var(`);
  }

  // Every radius value ends with px or rem (not var() references)
  for (const r of result.radius) {
    assert.match(r.value, /(px|rem)$/, `radius ${r.name} value ends with px or rem`);
  }

  // A trailing comment annotates its own line, not the next declaration
  const motionNote = (name) => result.motion.find((t) => t.name === name)?.note;
  assert.equal(motionNote("--duration-fast"), "color shifts, small state changes");
  assert.equal(motionNote("--duration-base"), "hover, press");
  assert.equal(motionNote("--duration-slow"), "dropdowns, panels, overlays");
  assert.equal(motionNote("--ease-standard"), null);

  // An unresolvable var() is published as no value, never as var() text
  for (const step of result.typography) {
    assert.ok(!(step.letterSpacing ?? "").startsWith("var("), `${step.name} letterSpacing is not a var() reference`);
  }

  // A commented-out declaration is not a note
  assert.equal(result.tracking.find((t) => t.name === "--tracking-mono")?.note, null);

  // Headings are set in the heading face and the rest of the scale in the body face
  const familyOf = (name) => result.typography.find((t) => t.name === name)?.family;
  assert.equal(familyOf("h1"), "--font-heading");
  assert.equal(familyOf("h7"), "--font-heading");
  assert.equal(familyOf("body"), "--font-body");
  assert.equal(familyOf("caption"), "--font-body");

  // Arrow headings ("Radius → rounded-sm / ...") label groups, not the first token
  assert.equal(result.typography.find((t) => t.name === "h1")?.note, null);
  assert.equal(result.fonts.find((t) => t.name === "--font-heading")?.note, null);
  assert.equal(result.shadows.find((t) => t.name === "--shadow-elevation-0")?.note, null);
  assert.equal(result.radius.find((t) => t.name === "--radius-sm")?.note, null);

  // Dark mode re-inks the elevations, so their samples need the dark value
  const elevation = result.shadows.find((t) => t.name === "--shadow-elevation-1");
  assert.ok(elevation.dark && elevation.dark !== elevation.value, "--shadow-elevation-1 has its own dark value");
});
