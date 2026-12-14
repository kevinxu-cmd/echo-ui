// Short inline code, such as `text-h1` or `aria-label`, is a token a reader
// scans as one word, so on Component Library pages it never breaks inside
// itself (a browser would otherwise break it after a hyphen). Longer code may
// still wrap, so it cannot push a phone-width page sideways: 24 characters of
// code fit a phone's text column with room to spare.

export const SHORT_CODE = 24;

/** @param {string} text */
export const isShortCode = (text) => text.length <= SHORT_CODE;

/** The class custom.css keeps on one line. */
export const NO_BREAK = "no-break";

const LIBRARY_PAGE = /^components\//;

/**
 * markdown-it plugin: marks short inline code on Component Library pages
 * (the Overview, Foundations, and every generated component page).
 * @param {import("markdown-it").default} md
 */
export function shortInlineCode(md) {
  const render = md.renderer.rules.code_inline;
  md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    if (LIBRARY_PAGE.test(env?.relativePath ?? "") && isShortCode(token.content)) token.attrJoin("class", NO_BREAK);
    return render(tokens, idx, options, env, self);
  };
}
