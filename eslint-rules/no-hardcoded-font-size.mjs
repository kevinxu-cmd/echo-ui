import { locFor, scanStrings } from "./class-strings.mjs";

/**
 * Body-copy sizes are token-only. Each of these px values is exactly what a
 * token already resolves to, so writing the number bypasses the line height
 * and letter spacing that travel with it and quietly drifts the type scale.
 *
 * Sizes with no token (11px micro-labels, display numerals, one-off heading
 * sizes) are deliberately not listed: they are the escape hatch.
 */
const TOKEN_FOR_PX = new Map([
  [16, "text-paragraph"],
  [14, "text-body"],
  [12, "text-small"],
  [10, "text-caption"],
]);

const PATTERN = /\btext-\[(\d+)px\]/g;

export default {
  meta: {
    type: "problem",
    docs: { description: "Use the font-size token instead of the px value it resolves to." },
    schema: [],
    messages: {
      useToken:
        "`{{found}}` is what `{{token}}` resolves to. Use `{{token}}`, which also carries the line height and letter spacing for that size.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    return scanStrings((node, text, quoteOffset) => {
      for (const match of text.matchAll(PATTERN)) {
        const token = TOKEN_FOR_PX.get(Number(match[1]));
        if (!token) continue;
        context.report({
          ...locFor(sourceCode, node, match.index, match[0].length, quoteOffset),
          messageId: "useToken",
          data: { found: match[0], token },
        });
      }
    });
  },
};
