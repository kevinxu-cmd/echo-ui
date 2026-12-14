// Design tokens, read out of the app's stylesheet. Ported from the design
// reference prototype's generator: nothing here is hand-maintained, because a
// list kept in a second place always falls behind the stylesheet.

/** Pulls one balanced `selector { ... }` block out of the stylesheet. */
function block(css, selector) {
  // Replace comments with spaces of equal length so indices line up
  const blanked = css.replace(/\/\*[\s\S]*?\*\//g, (m) => " ".repeat(m.length));

  // Build anchored pattern: selector must start at beginning or after }, ;, {, or whitespace
  // and be followed by optional whitespace and {
  const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|[}\\s;{])${escapedSelector}\\s*\\{`, "m");

  const match = pattern.exec(blanked);
  if (!match) return null;

  // Find the opening brace position
  const selectorStart = match[0][0] === "{" || match[0][0] === ";" || match[0][0] === "}" ? 1 : 0;
  const open = match.index + match[0].indexOf("{", selectorStart);

  // Find matching closing brace on the blanked copy
  let depth = 0;
  for (let i = open; i < blanked.length; i++) {
    if (blanked[i] === "{") depth++;
    else if (blanked[i] === "}") {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return null;
}

const COMMENT = /\/\*([\s\S]*?)\*\//g;

/** Collapses a CSS comment's leading stars and wrapping into one paragraph. */
function tidyComment(text) {
  return text
    .split("\n")
    .map((line) => line.trim().replace(/^\*+\s?/, ""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A comment that is itself a declaration is disabled source, not prose. */
const COMMENTED_DECLARATION = /^--[\w-]+\s*:/;

/** "Radius → rounded-sm / -md": a label, then the utilities it produces. */
const ARROW = /\s(?:→|->)\s/;

/** A period that ends a sentence, as opposed to the one in `h1..h7` or `0.5px`. */
const SENTENCE_END = /[^.]\.(?:\s|$)/;

/**
 * The group label a heading comment names, or null when the comment is prose.
 * A short title-shaped comment ("Surfaces", "Accent") labels the group that
 * follows it, and so does a short label followed by an arrow and the utilities
 * it produces ("Radius → rounded-sm / -md / -lg / -xl"). Anything with a
 * sentence in it is rationale for the next token, worth keeping: app.css
 * explains why several values are what they are.
 */
function headingOf(text) {
  if (!/^[A-Z]/.test(text) || SENTENCE_END.test(text)) return null;
  const arrow = ARROW.exec(text);
  if (arrow) {
    const label = text.slice(0, arrow.index).trim();
    return label.length <= 32 && label.split(" ").length <= 4 ? label : null;
  }
  return text.length <= 48 && !text.includes(".") && text.split(" ").length <= 6 ? text : null;
}

/**
 * Declarations in source order, each with its group heading and note. A
 * `/*! ... *\/` comment is a record for the stylesheet's maintainers (how a
 * value was derived and measured), so it is neither a heading nor a note.
 */
function declarations(body) {
  if (!body) return [];
  const comments = [...body.matchAll(COMMENT)]
    .filter((m) => !m[1].startsWith("!"))
    .map((m) => ({ start: m.index, end: m.index + m[0].length, text: tidyComment(m[1]) }))
    .filter((c) => !COMMENTED_DECLARATION.test(c.text));
  const stripped = body.replace(COMMENT, (m) => " ".repeat(m.length));
  const out = [];
  let group = null;
  let cursor = 0;
  for (const match of stripped.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    let note = null;
    for (const c of comments) {
      if (c.start < cursor || c.start >= match.index) continue;
      const heading = headingOf(c.text);
      if (heading) {
        group = heading;
        note = null;
      } else {
        note = c.text;
      }
    }
    // A comment right after the semicolon, with only spaces between, annotates
    // this declaration (`--duration-fast: 120ms; /* hover, press */`): never
    // the next line's, and not one followed by another declaration first.
    const end = match.index + match[0].length;
    const trailing = comments.find((c) => c.start >= end && /^[ \t]*$/.test(body.slice(end, c.start)));
    if (trailing) note = note ? `${note} ${trailing.text}` : trailing.text;
    cursor = trailing ? trailing.end : end;
    out.push({ name: `--${match[1]}`, value: match[2].trim(), group, note });
  }
  return out;
}

const VAR = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g;

/**
 * Follows var() chains so a value can be shown outside the stylesheet.
 * Returns null when a var() names a property that is never defined and has no
 * fallback: the browser then treats the whole declaration as unset, so there
 * is no value to show.
 */
function resolve(value, lookup, depth = 0) {
  if (value === null || !value.includes("var(") || depth > 8) return value;
  let unset = false;
  const next = value.replace(VAR, (whole, name, fallback) => {
    const found = lookup.get(name) ?? fallback;
    if (found === undefined) unset = true;
    return found ?? whole;
  });
  if (unset) return null;
  // Prevent infinite loops: if the value didn't change, we can't resolve further
  if (next === value) return value;
  return resolve(next, lookup, depth + 1);
}

const COLOR = /^(#|rgba?\(|hsla?\(|oklch\(|oklab\(|color-mix\(|transparent$|currentColor$)/i;
const LENGTH = /^-?\d*\.?\d+(px|rem|em|%|vh|vw)$/;

/**
 * A token row for a Tailwind theme scale. `dark` is set only when dark mode
 * resolves the token differently (the shadows re-ink); otherwise it is null.
 */
const scale = (decls, prefix, utility, lookup, darkLookup) =>
  decls
    .filter((d) => d.name.startsWith(prefix) && !d.name.slice(2).includes("--"))
    .map((d) => {
      const value = resolve(d.value, lookup);
      const dark = resolve(d.value, darkLookup);
      return { name: d.name, utility: utility(d.name), value, dark: dark === value ? null : dark, note: d.note };
    });

/**
 * The font token a type step is set in. A step's letter spacing names the
 * face it was tuned for (`var(--tracking-heading)` on h1 to h7), and each
 * tracking token pairs with the font token of the same name (`--font-heading`),
 * so that is the family. Null when the step names no tracking or the pair has
 * no font token.
 */
function pairedFamily(letterSpacing, theme) {
  const face = /^var\(\s*--tracking-([\w-]+)\s*[,)]/.exec(letterSpacing ?? "")?.[1];
  return face && theme.has(`--font-${face}`) ? `--font-${face}` : null;
}

export function buildTokens(css) {
  const rootDecls = declarations(block(css, ":root"));
  const darkDecls = declarations(block(css, ':root[data-theme="dark"]'));
  const themeDecls = declarations(block(css, "@theme inline"));
  const motionDecls = declarations(block(css, "@theme"));

  const light = new Map(rootDecls.map((d) => [d.name, d.value]));
  const dark = new Map(light);
  for (const d of darkDecls) dark.set(d.name, d.value);
  const theme = new Map(themeDecls.map((d) => [d.name, d.value]));
  const everything = new Map([...theme, ...motionDecls.map((d) => [d.name, d.value]), ...light]);
  const everythingDark = new Map([...theme, ...motionDecls.map((d) => [d.name, d.value]), ...dark]);

  const groups = new Map();
  for (const d of rootDecls) {
    const lightValue = resolve(d.value, light);
    if (!COLOR.test(lightValue)) continue;
    const key = d.group ?? "Other";
    if (!groups.has(key)) groups.set(key, { group: key, tokens: [] });
    groups.get(key).tokens.push({
      name: d.name,
      note: d.note,
      light: lightValue,
      dark: resolve(dark.get(d.name) ?? d.value, dark),
      raw: d.value,
      overriddenInDark: darkDecls.some((x) => x.name === d.name),
    });
  }

  const lengths = rootDecls
    .map((d) => ({ ...d, resolved: resolve(d.value, light) }))
    .filter((d) => LENGTH.test(d.resolved));
  const lengthRow = (d) => ({ name: d.name, utility: null, value: d.resolved, note: d.note });

  return {
    colors: [...groups.values()],
    typography: themeDecls
      .filter((d) => /^--text-[\w-]+$/.test(d.name) && !d.name.slice(2).includes("--"))
      .filter((d) => !COLOR.test(resolve(d.value, everything)))
      .map((d) => ({
        name: d.name.replace("--text-", ""),
        utility: `text-${d.name.replace("--text-", "")}`,
        size: resolve(d.value, everything),
        lineHeight: theme.has(`${d.name}--line-height`) ? resolve(theme.get(`${d.name}--line-height`), everything) : null,
        letterSpacing: theme.has(`${d.name}--letter-spacing`) ? resolve(theme.get(`${d.name}--letter-spacing`), everything) : null,
        fontWeight: theme.has(`${d.name}--font-weight`) ? resolve(theme.get(`${d.name}--font-weight`), everything) : null,
        family: pairedFamily(theme.get(`${d.name}--letter-spacing`), theme),
        note: d.note,
      })),
    spacing: lengths.filter((d) => d.name.startsWith("--space-")).map(lengthRow),
    strokes: lengths.filter((d) => d.name.startsWith("--stroke-")).map(lengthRow),
    layout: lengths.filter((d) => !/^--(space|stroke|radius)-/.test(d.name)).map(lengthRow),
    radius: scale(themeDecls, "--radius-", (n) => `rounded-${n.replace("--radius-", "")}`, everything, everythingDark),
    shadows: scale(themeDecls, "--shadow-", (n) => `shadow-${n.replace("--shadow-", "")}`, everything, everythingDark),
    fonts: scale(themeDecls, "--font-", (n) => `font-${n.replace("--font-", "")}`, everything, everythingDark).filter(
      (t) => !t.name.startsWith("--font-weight"),
    ),
    weights: scale(themeDecls, "--font-weight-", (n) => `font-${n.replace("--font-weight-", "")}`, everything, everythingDark),
    tracking: scale(themeDecls, "--tracking-", (n) => `tracking-${n.replace("--tracking-", "")}`, everything, everythingDark),
    motion: motionDecls
      .filter((d) => /^--(duration|ease|animate)-/.test(d.name))
      .map((d) => ({ name: d.name, utility: null, value: resolve(d.value, everything), note: d.note })),
  };
}

// The docs render English only; see the harness's UNUSED_FONTS.
const CJK_FACE = /LXGW|NotoSansTC/;

/** The stylesheet's Latin @font-face rules, pointed at the harness's copies. */
export function extractFontFaces(css, urlPrefix) {
  return [...css.matchAll(/@font-face\s*\{[^}]*\}/g)]
    .map((m) => m[0])
    .filter((face) => !CJK_FACE.test(face))
    .map((face) => face.replace(/url\("\/fonts\//g, `url("${urlPrefix}`))
    .join("\n\n");
}
