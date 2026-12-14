import { locFor, scanStrings } from "./class-strings.mjs";

/**
 * Letter spacing is token-driven app-wide. A raw length in `tracking-[...]`
 * opts one element out of the scale, which is how the spacing drifted before.
 * `tracking-[var(--tracking-body)]` is allowed - that is the token, just
 * spelled the long way.
 *
 * Examples here name a real token: Tailwind scans this file too, and a
 * placeholder such as an ellipsis inside the brackets becomes an invalid CSS rule.
 */
const PATTERN = /\btracking-\[([^\]]+)\]/g;

export default {
  meta: {
    type: "problem",
    docs: { description: "Use a tracking token rather than a hand-written letter spacing." },
    schema: [],
    messages: {
      useToken:
        "`{{found}}` hardcodes letter spacing. Use a tracking utility (`tracking-body`, `tracking-heading`, `tracking-mono`) or a token spelled out, such as `tracking-[var(--tracking-body)]`.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    return scanStrings((node, text, quoteOffset) => {
      for (const match of text.matchAll(PATTERN)) {
        if (match[1].startsWith("var(")) continue;
        context.report({
          ...locFor(sourceCode, node, match.index, match[0].length, quoteOffset),
          messageId: "useToken",
          data: { found: match[0] },
        });
      }
    });
  },
};
