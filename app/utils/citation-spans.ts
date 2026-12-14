import type { MessageCitation, MessageCitationSpan } from "~/types/message";

const CITE_RE = /\[(\d+)\]/g;

export function citationSpansFromRaw(raw: unknown): MessageCitationSpan[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const spans = raw
    .filter(
      (item): item is Record<string, unknown> =>
        item != null &&
        typeof item === "object" &&
        typeof item.mark_index === "number" &&
        typeof item.quote === "string" &&
        Boolean(item.document_id),
    )
    .map((item) => ({
      markIndex: Number(item.mark_index),
      n: Number(item.n),
      documentId: String(item.document_id),
      chunkId: String(item.chunk_id ?? ""),
      quote: String(item.quote),
      docStart: Number(item.doc_start),
      docEnd: Number(item.doc_end),
      page: typeof item.page === "number" ? item.page : null,
    }));
  return spans.length ? spans : undefined;
}

export function citationSpansByMark(
  expandedContent: string,
  citations: readonly MessageCitation[] | undefined,
): (MessageCitationSpan | undefined)[] {
  const byIndex = new Map<number, MessageCitationSpan>();
  for (const citation of citations ?? []) {
    for (const span of citation.spans ?? []) byIndex.set(span.markIndex, span);
  }
  return [...expandedContent.matchAll(CITE_RE)].map((match, index) => {
    const span = byIndex.get(index);
    return span && span.n === Number(match[1]) ? span : undefined;
  });
}

const PAGES_AHEAD = 2;
const PAGES_KEPT = 10;

export function pagesToMount(
  mounted: ReadonlySet<number>,
  firstVisible: number,
  lastVisible: number,
  total: number,
): Set<number> {
  const next = new Set<number>();
  for (const page of mounted) {
    if (page >= firstVisible - PAGES_KEPT && page <= lastVisible + PAGES_KEPT) next.add(page);
  }
  const from = Math.max(1, firstVisible - PAGES_AHEAD);
  const to = Math.min(total, lastVisible + PAGES_AHEAD);
  for (let page = from; page <= to; page += 1) next.add(page);
  return next;
}

const MARK_SEPARATOR_RE = /^[\s,，、]*$/;

export function dedupeCitationMarks(
  expandedContent: string,
  citations: readonly MessageCitation[] | undefined,
): { text: string; spans: (MessageCitationSpan | undefined)[]; hidden: Set<number> } {
  const spans = citationSpansByMark(expandedContent, citations);
  const canonical = new Map<string, number>();
  const shown = new Set<number>();
  const cited = new Set<number>();
  const kept: (MessageCitationSpan | undefined)[] = [];
  let text = "";
  let cursor = 0;
  let previous: { n: number; spanned: boolean } | null = null;
  [...expandedContent.matchAll(CITE_RE)].forEach((match, index) => {
    const n = Number(match[1]);
    const span = spans[index];
    cited.add(n);
    let display = n;
    if (span) {
      const key = `${span.documentId}:${span.docStart}:${span.docEnd}`;
      display = canonical.get(key) ?? n;
      canonical.set(key, display);
    }
    const between = expandedContent.slice(cursor, match.index);
    cursor = match.index + match[0].length;
    if (previous && previous.spanned && span && previous.n === display && MARK_SEPARATOR_RE.test(between)) {
      return;
    }
    text += `${between}[${display}]`;
    kept.push(span);
    shown.add(display);
    previous = { n: display, spanned: Boolean(span) };
  });
  text += expandedContent.slice(cursor);
  return { text, spans: kept, hidden: new Set([...cited].filter((n) => !shown.has(n))) };
}
