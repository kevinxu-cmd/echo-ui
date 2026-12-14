/**
 * Shared scanner for the class-name rules.
 *
 * Class names reach the DOM through more than `className="..."`: `cn()`,
 * `clsx()`, `cva()` variant maps, ternaries and template literals all end up
 * as class strings. Rather than chase each shape, these rules walk every
 * string in the file and match on the utility pattern itself. The patterns are
 * specific enough (`text-[12px]`, `tracking-[2px]`, `bg-[#fff]`) that prose
 * does not collide with them.
 */

/** Visitor that hands `report(node, text, offsetInNode)` every string in the file. */
export function scanStrings(report) {
  return {
    Literal(node) {
      if (typeof node.value === "string") report(node, node.value, 1);
    },
    TemplateElement(node) {
      report(node, node.value.raw, 1);
    },
  };
}

/**
 * Turns a match inside a string into a source range, so the squiggle lands on
 * the offending utility instead of the whole class list. Falls back to the
 * node when the string was escaped and the offsets no longer line up.
 */
export function locFor(sourceCode, node, index, length, quoteOffset) {
  const start = node.range[0] + quoteOffset + index;
  const end = start + length;
  if (end > node.range[1]) return { node };
  return {
    loc: { start: sourceCode.getLocFromIndex(start), end: sourceCode.getLocFromIndex(end) },
  };
}
