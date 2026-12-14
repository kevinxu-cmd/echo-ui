import { describe, expect, it } from "vitest";

import { expandBracketCitationLists } from "~/components/chat/chat-citation";
import type { MessageCitation, MessageCitationSpan } from "~/types/message";

import { citationSpansByMark, citationSpansFromRaw, dedupeCitationMarks, pagesToMount } from "./citation-spans";

function span(markIndex: number, n: number, quote: string): MessageCitationSpan {
  return { markIndex, n, documentId: "doc", chunkId: "chunk", quote, docStart: 0, docEnd: 1, page: 254 };
}

describe("citationSpansByMark", () => {
  it("gives each mark occurrence its own span, counting expanded lists in order", () => {
    const content = expandBracketCitationLists(
      "電放是指授權 Forwarder 採電報放貨 [1, 2]。\n- 收回正本 [3]。\n- 通知代理 [3]。\n- 其他 [2]",
    );
    const citations: MessageCitation[] = [
      { documentId: "doc", spans: [span(0, 1, "授權 Forwarder")] },
      { documentId: "doc", spans: [span(1, 2, "授權 Forwarder")] },
      { documentId: "doc", spans: [span(2, 3, "1.全套正本收回"), span(3, 3, "3.通知國外代理")] },
    ];

    expect(citationSpansByMark(content, citations).map((s) => s?.quote)).toEqual([
      "授權 Forwarder",
      "授權 Forwarder",
      "1.全套正本收回",
      "3.通知國外代理",
      undefined,
    ]);
  });

  it("ignores a span whose source number no longer matches the mark", () => {
    const citations: MessageCitation[] = [{ documentId: "doc", spans: [span(0, 2, "x")] }];
    expect(citationSpansByMark("Claim [1]", citations)).toEqual([undefined]);
    expect(citationSpansByMark("Claim [1]", undefined)).toEqual([undefined]);
  });
});

describe("citationSpansFromRaw", () => {
  it("maps API spans and drops malformed entries", () => {
    expect(
      citationSpansFromRaw([
        { mark_index: 0, n: 1, document_id: "d", chunk_id: "c", quote: "q", doc_start: 5, doc_end: 6, page: null },
        { n: 1, quote: "missing index" },
      ]),
    ).toEqual([{ markIndex: 0, n: 1, documentId: "d", chunkId: "c", quote: "q", docStart: 5, docEnd: 6, page: null }]);
    expect(citationSpansFromRaw(undefined)).toBeUndefined();
  });
});

describe("pagesToMount", () => {
  it("loads visible pages plus two ahead and unloads pages more than ten away", () => {
    expect([...pagesToMount(new Set(), 254, 254, 269)].sort((a, b) => a - b)).toEqual([252, 253, 254, 255, 256]);
    const scrolled = pagesToMount(new Set([240, 250, 252, 253, 254, 255, 256]), 262, 263, 269);
    expect([...scrolled].sort((a, b) => a - b)).toEqual([252, 253, 254, 255, 256, 260, 261, 262, 263, 264, 265]);
    expect([...pagesToMount(new Set(), 1, 1, 2)]).toEqual([1, 2]);
  });
});

describe("dedupeCitationMarks", () => {
  const at = (markIndex: number, n: number, docStart: number): MessageCitationSpan => ({
    ...span(markIndex, n, `q${docStart}`),
    docStart,
    docEnd: docStart + 10,
  });

  it("collapses adjacent marks that resolve to the same source text", () => {
    const citations: MessageCitation[] = [{ spans: [at(0, 1, 100)] }, { spans: [at(1, 2, 100)] }];
    const result = dedupeCitationMarks("可以提貨 [1], [2]。", citations);
    expect(result.text).toBe("可以提貨 [1]。");
    expect(result.spans.map((s) => s?.n)).toEqual([1]);
    expect([...result.hidden]).toEqual([2]);
  });

  it("keeps adjacent marks with different spans", () => {
    const citations: MessageCitation[] = [{ spans: [at(0, 1, 100)] }, { spans: [at(1, 2, 300)] }];
    expect(dedupeCitationMarks("A [1][2]", citations).text).toBe("A [1][2]");
  });

  it("shows the canonical number when the same quote backs two sentences", () => {
    const citations: MessageCitation[] = [{ spans: [at(0, 1, 100)] }, { spans: [at(1, 2, 100)] }];
    const result = dedupeCitationMarks("甲 [1]。乙 [2]。", citations);
    expect(result.text).toBe("甲 [1]。乙 [1]。");
    expect(result.spans.map((s) => s?.markIndex)).toEqual([0, 1]);
  });

  it("never merges a mark that has no span", () => {
    const citations: MessageCitation[] = [{ spans: [at(0, 1, 100)] }, {}];
    const result = dedupeCitationMarks("A [1], [2] B [1]", citations);
    expect(result.text).toBe("A [1], [2] B [1]");
    expect(result.hidden.size).toBe(0);
  });
});
