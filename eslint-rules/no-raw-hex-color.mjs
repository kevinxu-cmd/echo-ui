import { locFor, scanStrings } from "./class-strings.mjs";

/**
 * Colour in a class name comes from a token, always - a literal hex there has
 * no dark-mode counterpart and no name, so it survives every theme sweep.
 *
 * This deliberately only looks at class names. A hex in plain data is a
 * different thing and stays legal: theme preview swatches have to paint the
 * theme you are not in, a colour picker's value is user data, and a canvas
 * fill reads `var(--token, #fallback)` because canvas cannot resolve tokens.
 */
const PATTERN =
  /\b(?:bg|text|border|fill|stroke|shadow|ring|outline|decoration|accent|caret|from|via|to)-\[#[0-9a-fA-F]{3,8}\]/g;

export default {
  meta: {
    type: "problem",
    docs: { description: "Use a colour token rather than a literal hex in a class name." },
    schema: [],
    messages: {
      useToken:
        "`{{found}}` hardcodes a colour. Use a token, e.g. `text-[var(--text-primary)]` or `bg-[var(--bg-secondary)]`.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode();
    return scanStrings((node, text, quoteOffset) => {
      for (const match of text.matchAll(PATTERN)) {
        context.report({
          ...locFor(sourceCode, node, match.index, match[0].length, quoteOffset),
          messageId: "useToken",
          data: { found: match[0] },
        });
      }
    });
  },
};
