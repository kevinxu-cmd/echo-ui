// Where the props table may wrap a long name or type. A word longer than
// LONG_WORD would widen its column past the type column's 160px minimum and
// push the table into a sideways scroll, so it gets places to wrap: between
// the words of a camelCase name or identifier, and, in a type, after the
// punctuation that joins its parts. Shorter words stay whole. The table
// renders each place as a <wbr>, which adds no character to copied text.
//
// Written as a character scan rather than a lookbehind regex, which Safari
// before 16.4 cannot parse (and one unparsable regex breaks the whole theme).

export const LONG_WORD = 20;

const JOINERS = "<(,|&";
const isLowerOrDigit = (char) => /[a-z0-9]/.test(char);
const isUpper = (char) => /[A-Z]/.test(char);

/** True when `word` may wrap between index `i - 1` and `i`. */
function breaksBefore(word, i, kind) {
  const before = word[i - 1];
  return (kind === "type" && JOINERS.includes(before)) || (isLowerOrDigit(before) && isUpper(word[i]));
}

/**
 * Splits `text` into pieces, each marked `wrap` when a line may break right
 * before it. `kind` is "name" (camelCase breaks only) or "type" (also after
 * `<`, `(`, `,`, `|`, and `&`).
 * @param {string} text
 * @param {"name" | "type"} kind
 * @returns {{ text: string, wrap: boolean }[]}
 */
export function pieces(text, kind) {
  return text.split(/(\s+)/).flatMap((word) => {
    if (word.length <= LONG_WORD) return [{ text: word, wrap: false }];
    const out = [];
    let start = 0;
    for (let i = 1; i < word.length; i++) {
      if (!breaksBefore(word, i, kind)) continue;
      out.push({ text: word.slice(start, i), wrap: start > 0 });
      start = i;
    }
    out.push({ text: word.slice(start), wrap: start > 0 });
    return out;
  });
}
