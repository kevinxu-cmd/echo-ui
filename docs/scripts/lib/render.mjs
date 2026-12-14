// Page model to Markdown. VitePress compiles page Markdown as a Vue template,
// so every piece of prose that came from source comments is escaped: `<` so a
// mention of <Button> stays text, and the whole block goes inside v-pre so
// {{ ... }} is never interpolated.

const FENCE = /^(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n\1[ \t]*$/gm;

function escapeText(text) {
  // Inline code spans are escaped by the Markdown renderer itself.
  return text
    .split(/(`[^`\n]+`)/)
    .map((chunk, i) => (i % 2 ? chunk : chunk.replace(/</g, "&lt;").replace(/>/g, "&gt;")))
    .join("");
}

export function escapeProse(markdown) {
  if (!markdown) return "";
  let out = "";
  let last = 0;
  for (const match of markdown.matchAll(FENCE)) {
    out += escapeText(markdown.slice(last, match.index)) + match[0];
    last = match.index + match[0].length;
  }
  out += escapeText(markdown.slice(last));
  return `<div v-pre>\n\n${out.trim()}\n\n</div>\n`;
}

// Abbreviations whose period never ends a sentence.
const ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf)\.$/i;

/**
 * The first sentence of a JSDoc summary, for an Overview card. A period ends
 * it only when whitespace or the end of the text follows, outside parentheses,
 * and not after an abbreviation such as "e.g.".
 */
export function firstSentence(text) {
  if (!text) return null;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "(") depth++;
    else if (char === ")") depth = Math.max(0, depth - 1);
    else if (".!?".includes(char) && depth === 0 && (i + 1 === text.length || /\s/.test(text[i + 1]))) {
      if (char === "." && ABBREVIATION.test(text.slice(0, i + 1))) continue;
      return text.slice(0, i + 1).trim();
    }
  }
  return text.trim();
}

const heading = (text) => text.replace(/[<>{}]/g, "");

function fence(code, lang = "tsx") {
  const longest = Math.max(0, ...[...code.matchAll(/`+/g)].map((m) => m[0].length));
  const ticks = "`".repeat(Math.max(3, longest + 1));
  return `${ticks}${lang}\n${code}\n${ticks}`;
}

/** `import Default, { Named } from "..."`, with either part left out when empty. */
function importLine(entry) {
  const bindings = [entry.defaultImport, entry.importNames.length ? `{ ${entry.importNames.join(", ")} }` : null].filter(Boolean);
  return fence(`import ${bindings.join(", ")} from "${entry.importPath}";`);
}

/** Text as a double-quoted HTML attribute value, which Vue decodes back. */
const attribute = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// `name` is the story's display name, which titles the preview's frame.
const preview = (story) =>
  `<StoryPreview file="${story.file}" story="${story.exportName}" name="${attribute(story.name)}" :min-height="${story.minHeight ?? 0}" />`;

export function renderComponent(page) {
  const out = [`# ${heading(page.title)}`, "", `<ComponentTag :tag="$params.page.tag" />`, ""];
  if (page.summary) out.push(escapeProse(page.summary));
  out.push(importLine(page), "");
  if (page.guidance) out.push(escapeProse(page.guidance));

  if (page.stories.length) {
    out.push("## Examples", "");
    for (const story of page.stories) {
      out.push(`### ${heading(story.name)}`, "");
      if (story.description) out.push(escapeProse(story.description));
      out.push(preview(story), "", "<StoryCode>", "", fence(story.code), "", "</StoryCode>", "");
    }
  }

  out.push("## Props", "");
  page.exports.forEach((exp, i) => {
    if (page.exports.length > 1) out.push(`### ${heading(exp.name)}`, "");
    if (i > 0 && exp.description) out.push(escapeProse(exp.description));
    out.push(`<PropsTable :rows="$params.page.exports[${i}].props" />`, "");
  });
  return out.join("\n");
}
