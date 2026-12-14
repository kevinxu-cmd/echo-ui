/**
 * Reflow a system prompt for paragraph display.
 *
 * Prompts are frequently pasted from sources that hard-wrap lines at a fixed
 * column (a doc, another tool, an email) with indented continuation lines.
 * Rendered verbatim in a whitespace-preserving container, every one of those
 * hard wraps shows up as a line break mid-sentence, so the prompt reads as a
 * ragged column instead of a paragraph.
 *
 * `reflowPromptText` collapses those accidental soft wraps back into flowing
 * paragraphs while keeping the structure a human author actually intends:
 *   - blank lines stay as paragraph separators (runs collapse to one blank line)
 *   - list / heading lines (`-`, `*`, `•`, `1.`, `1)`, `#`) keep their own line
 *   - every other run of consecutive non-blank lines is joined with a space
 *
 * Runs of spaces/tabs within a line collapse to a single space and each line is
 * trimmed, which also strips the leading indentation left by wrapped source
 * text. The result is safe to render in a `whitespace-pre-wrap` container: the
 * remaining newlines are only the intended paragraph and list breaks.
 */

/** Lines that carry their own structure and must not be merged into a paragraph. */
const LIST_OR_HEADING = /^(?:[-*•]\s|\d+[.)]\s|#{1,6}\s)/;

export function reflowPromptText(raw: string): string {
  if (!raw) return "";

  const lines = raw.replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      out.push(paragraph.join(" "));
      paragraph = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.replace(/[ \t]+/g, " ").trim();

    if (line === "") {
      flushParagraph();
      // Collapse consecutive blank lines into a single paragraph separator.
      if (out.length > 0 && out[out.length - 1] !== "") out.push("");
      continue;
    }

    if (LIST_OR_HEADING.test(line)) {
      flushParagraph();
      out.push(line);
      continue;
    }

    paragraph.push(line);
  }
  flushParagraph();

  // Drop separators that ended up leading or trailing after trimming.
  while (out.length > 0 && out[0] === "") out.shift();
  while (out.length > 0 && out[out.length - 1] === "") out.pop();

  return out.join("\n");
}
