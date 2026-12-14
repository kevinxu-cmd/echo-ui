import {
  Fragment,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import ReactMarkdown, { type Options as MarkdownOptions } from "react-markdown";
import remarkGfm from "remark-gfm";
import { useTranslation } from "react-i18next";
import { CheckCircle2, FileText } from "lucide-react";
import type { MessageCitation, MessageCitationSpan } from "~/types/message";
import { Button } from "~/components/ui/atoms/button";
import { Card } from "~/components/ui/molecules/card";
import { documentImageSrc } from "~/lib/document-images";
import { splitImageMarkers, type PlacedCitationImage } from "~/utils/citation-images";
import { dedupeCitationMarks } from "~/utils/citation-spans";

export type CitationClickInfo = {
  documentId: string;
  chunkId?: string;
  chunkContent?: string;
  highlightPhrase: string;
  sourceType?: "rag" | "attachment" | "sql";
  attachmentId?: string;
  filename?: string;
  excerpt?: string;
  span?: MessageCitationSpan;
  sheet?: number;
  highlightCells?: [number, string][];
  rowSpan?: { page: number; start: number; end: number };
  pageTarget?: { page: number; boxes: { x0: number; y0: number; x1: number; y1: number }[] };
};

export type SqlVerification = {
  verified: ReadonlySet<string>;
  pending: string | null;
  onVerify: (sql: string) => void;
};

export function citationHighlightPhraseFromChunk(content: string, maxLen = 200): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (!normalized) return "";
  return normalized.length <= maxLen ? normalized : normalized.slice(0, maxLen);
}

/** Prefer a document-body offset (txt/md/docx) over raw chunk text for markdown preview highlight. */
export function citationHighlightPhraseForChunk(
  documentContent: string | undefined,
  chunkContent: string | undefined,
  contentOffset: number | null | undefined,
  fallbackPhrase?: string | null,
): string {
  if (
    contentOffset != null &&
    contentOffset >= 0 &&
    documentContent &&
    contentOffset < documentContent.length
  ) {
    return citationHighlightPhraseFromChunk(documentContent.slice(contentOffset));
  }
  return citationHighlightPhraseFromChunk(chunkContent ?? "") || fallbackPhrase || "";
}

type ChatCitationEntry = {
  index: number;
  label: string;
  phrase: string;
  fileName?: string;
  documentId: string;
  chunkId: string;
  chunkContent?: string;
  shortTitle: string;
  sectionHeading: string;
  excerpt: string;
  sourcePath: string;
  highlightPhrase: string;
  sourceType?: "rag" | "attachment" | "sql";
  attachmentId?: string;
  sourceUrl?: string;
  sql?: string;
  sheet?: number;
  highlightCells?: [number, string][];
  rowSpan?: { page: number; start: number; end: number };
};

function citationEntryFromMessage(n: number, raw: MessageCitation, sqlHeading: string): ChatCitationEntry {
  const isAttachment = raw.sourceType === "attachment";
  const isSql = raw.sourceType === "sql";
  const content = raw.chunkContent ?? raw.excerpt ?? "";
  const title = isAttachment
    ? (raw.filename ?? "Attached file")
    : isSql
      ? (raw.filename ?? sqlHeading)
      : (raw.documentName ?? raw.filename ?? "Document");
  return {
    index: n,
    label: `[${n}]`,
    phrase: content.slice(0, 80),
    documentId: raw.documentId ?? "",
    chunkId: raw.chunkId ?? "",
    chunkContent: raw.chunkContent,
    fileName: title,
    shortTitle: title,
    sectionHeading: isAttachment ? "Attached file" : isSql ? sqlHeading : `Excerpt ${n}`,
    excerpt: content.slice(0, 300),
    sourcePath: isAttachment || (isSql && !raw.documentId)
      ? ""
      : `/dataroom?file=${encodeURIComponent(raw.documentId ?? "")}`,
    highlightPhrase: citationHighlightPhraseFromChunk(content),
    sourceType: raw.sourceType,
    attachmentId: raw.attachmentId,
    sourceUrl: raw.sourceUrl,
    sql: isSql ? raw.sql : undefined,
    sheet: isSql ? raw.sheet : undefined,
    highlightCells: isSql ? raw.highlightCells : undefined,
    rowSpan: isSql ? raw.rowSpan : undefined,
  };
}

const CITE_SPLIT = /(\[\d+\])/g;
const INLINE_CITATION_RE = /\[\d+\]/;
const BRACKET_CITATION_LIST_RE = /\[(\d+(?:\s*,\s*\d+)+)\]/g;

export function assistantContentHasInlineCitations(content: string): boolean {
  return INLINE_CITATION_RE.test(content) || BRACKET_CITATION_LIST_RE.test(content);
}

/** Expand model outputs like [3, 4, 7] into separate [3] [4] [7] cite tokens. */
export function expandBracketCitationLists(content: string): string {
  return content.replace(BRACKET_CITATION_LIST_RE, (_match, inner: string) =>
    inner
      .split(/\s*,\s*/)
      .map((part: string) => `[${part.trim()}]`)
      .join(" "),
  );
}

type Segment = { kind: "md"; text: string } | { kind: "cite"; n: number };

function segmentAssistantContent(content: string): Segment[] {
  if (!content) return [];
  const raw = content.split(CITE_SPLIT);
  const out: Segment[] = [];
  for (const piece of raw) {
    if (piece === "") continue;
    const m = piece.match(/^\[(\d+)\]$/);
    if (m) out.push({ kind: "cite", n: Number(m[1]) });
    else out.push({ kind: "md", text: piece });
  }
  return out;
}

function needsSpaceBeforeCitation(segments: Segment[], citeSegmentIndex: number): boolean {
  if (citeSegmentIndex <= 0) return false;
  const prev = segments[citeSegmentIndex - 1];
  if (prev.kind !== "md" || prev.text.length === 0) return false;
  return !/\s$/.test(prev.text);
}

function CitationHoverPeek({
  entry,
  sqlVerification,
}: {
  entry: ChatCitationEntry;
  sqlVerification?: SqlVerification;
}) {
  const { t } = useTranslation("common");
  const sql = entry.sql;
  const verified = Boolean(sql && sqlVerification?.verified.has(sql));
  return (
    <Card
      padding="none"
      className="chat-type overflow-hidden border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-lg"
    >
      <div className="flex items-center gap-2 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-tertiary)] px-3 py-2.5">
        <div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-[var(--bg-secondary)] text-[var(--text-primary)]">
          <FileText className="size-3.5" strokeWidth={2} aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-small font-medium leading-4 text-[var(--text-secondary)]"          >
            Source {entry.index} · {entry.shortTitle}
          </p>
        </div>
      </div>
      <div className="max-h-[min(18rem,46vh)] overflow-y-auto bg-[var(--bg-secondary)] px-3 py-3 md:px-4 md:py-3.5">
        <p
          className="text-body font-medium leading-5 text-[var(--text-primary)]"        >
          {entry.sectionHeading}
        </p>
        {entry.sourceUrl && (
          <a
            href={entry.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="mt-1 block truncate text-small text-[var(--accent-blue)] hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {entry.sourceUrl}
          </a>
        )}
        <blockquote className="mt-2.5 border-l-2 border-solid border-[var(--border-default)] pl-3">
          <p
            className="text-small font-normal leading-relaxed text-[var(--text-secondary)]"          >
            {entry.excerpt}
          </p>
        </blockquote>
        {sql && sqlVerification ? (
          <Button
            variant="outline"
            size="xs"
            className="mt-3"
            disabled={verified || sqlVerification.pending === sql}
            onClick={(e) => {
              e.stopPropagation();
              sqlVerification.onVerify(sql);
            }}
          >
            <CheckCircle2 className="size-3.5" strokeWidth={2} aria-hidden />
            {verified
              ? t("chat.citation.markedCorrect", "Marked as correct")
              : t("chat.citation.markCorrect", "Mark as correct")}
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

const BARE_URL_RE = /(?<![[(])(https?:\/\/[^\s<>\])]+)/g;

function linkifyBareUrls(text: string): string {
  return text.replace(BARE_URL_RE, (url) => `[${url}](${url})`);
}

const mdComponents = {
  p: ({ children }: { children?: ReactNode }) => (
    <p className="align-baseline [&:has(>strong:only-child)]:my-2 [&:has(>strong:only-child)]:mt-3 [&:has(>strong:only-child)]:block [&:has(>strong:only-child)]:w-full [&:has(>strong:only-child)]:font-semibold first:[&:has(>strong:only-child)]:mt-0 [&:not(:has(>strong:only-child))]:my-0 [&:not(:has(>strong:only-child))]:inline [&:not(:has(>strong:only-child))]:max-w-none">
      {children}
    </p>
  ),
  strong: ({ children }: { children?: ReactNode }) => (
    <strong className="font-semibold">{children}</strong>
  ),
  hr: () => (
    <hr className="my-4 block w-full max-w-full border-0 border-t border-solid border-[var(--text-disabled)]/40" />
  ),
  pre: ({ children }: { children?: ReactNode }) => (
    <pre className="my-2 max-w-full overflow-x-auto">{children}</pre>
  ),
  table: ({ children }: { children?: ReactNode }) => (
    <div className="my-3 max-w-full overflow-x-auto rounded-md border border-solid border-[var(--border-subtle)]">
      <table className="w-full border-collapse text-small">{children}</table>
    </div>
  ),
  thead: ({ children }: { children?: ReactNode }) => (
    <thead className="border-0 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">{children}</thead>
  ),
  tr: ({ children }: { children?: ReactNode }) => (
    <tr className="border-0 border-t border-solid border-[var(--border-subtle)] first:border-t-0">{children}</tr>
  ),
  th: ({ children }: { children?: ReactNode }) => (
    <th className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--text-secondary)]">{children}</th>
  ),
  td: ({ children }: { children?: ReactNode }) => (
    <td className="px-3 py-2 align-top">{children}</td>
  ),
  a: ({ href, children }: { href?: string; children?: ReactNode }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="text-[var(--accent-blue)] underline decoration-[var(--accent-blue)]/35 underline-offset-[3px] hover:decoration-[var(--accent-blue)]/55"
    >
      {children}
    </a>
  ),
};

const gfmPlugins = [[remarkGfm, { singleTilde: false }]] satisfies MarkdownOptions["remarkPlugins"];

function MarkdownChunk({ text }: { text: string }) {
  if (!text) return null;
  return <ReactMarkdown remarkPlugins={gfmPlugins} components={mdComponents}>{linkifyBareUrls(text)}</ReactMarkdown>;
}

function withSpan(
  entry: ChatCitationEntry,
  span: MessageCitationSpan,
  citations: readonly MessageCitation[],
  heading: (fileName: string, page: number | null) => string,
): ChatCitationEntry {
  const source = citations.find((c) => c.documentId === span.documentId && c.documentName);
  const fileName = source?.documentName ?? entry.fileName ?? "Document";
  const quote = citationHighlightPhraseFromChunk(span.quote, 1000);
  return {
    ...entry,
    documentId: span.documentId,
    chunkId: span.chunkId,
    chunkContent: undefined,
    fileName,
    shortTitle: fileName,
    sectionHeading: heading(fileName, span.page),
    excerpt: quote,
    highlightPhrase: quote,
  };
}

function ChatCitationMark({
  n,
  citations,
  span,
  onCitationClick,
  sqlVerification,
}: {
  n: number;
  citations?: MessageCitation[];
  span?: MessageCitationSpan;
  onCitationClick?: (info: CitationClickInfo) => void;
  sqlVerification?: SqlVerification;
}) {
  const { t } = useTranslation("common");
  const raw = citations?.[n - 1];
  const base = raw ? citationEntryFromMessage(n, raw, t("chat.citation.sqlResult", "Found in your spreadsheets")) : null;
  const entry =
    base && span && citations
      ? withSpan(base, span, citations, (fileName, page) =>
          page
            ? t("chat.citation.quoteSource", "{{filename}} · p.{{page}}", { filename: fileName, page })
            : fileName,
        )
      : base;
  const [hover, setHover] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearLeaveTimer = useCallback(() => {
    if (leaveTimer.current) {
      clearTimeout(leaveTimer.current);
      leaveTimer.current = null;
    }
  }, []);

  const updateAnchor = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const panelW = 320;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - panelW - 8));
    setAnchor({ x: left, y: r.bottom + 6 });
  }, []);

  const scheduleHoverOff = useCallback(() => {
    clearLeaveTimer();
    leaveTimer.current = setTimeout(() => setHover(false), 120);
  }, [clearLeaveTimer]);

  useEffect(() => () => clearLeaveTimer(), [clearLeaveTimer]);

  const showHoverPeek = hover && anchor && entry;

  const citeInner = (
    <span className="whitespace-nowrap font-mono tracking-mono tabular-nums">[{n}]</span>
  );

  if (!entry) {
    return (
      <span className="inline align-baseline font-[inherit] text-[var(--text-secondary)]">
        {citeInner}
      </span>
    );
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="inline cursor-pointer border-0 bg-transparent p-0 align-baseline font-[inherit] text-[0.95em] leading-[inherit] text-[var(--accent-blue)] underline decoration-[var(--accent-blue)]/35 underline-offset-[3px] transition-colors duration-fast ease-out hover:text-[var(--accent-blue)] hover:decoration-[var(--accent-blue)]/55 active:text-[var(--accent-blue)] focus:outline-none"
        aria-label={`Citation ${n}, ${entry.shortTitle}.${entry.sourcePath ? " Opens source in Dataroom preview." : ""}`}
        onMouseEnter={() => {
          clearLeaveTimer();
          updateAnchor();
          setHover(true);
        }}
        onMouseLeave={scheduleHoverOff}
        onMouseDown={(e) => {
          e.preventDefault();
        }}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setHover(false);
          onCitationClick?.({
            documentId: entry.documentId,
            chunkId: entry.chunkId,
            chunkContent: entry.chunkContent,
            highlightPhrase: entry.highlightPhrase,
            sourceType: entry.sourceType,
            attachmentId: entry.attachmentId,
            filename: entry.fileName,
            excerpt: entry.excerpt,
            span,
            sheet: entry.sheet,
            highlightCells: entry.highlightCells,
            rowSpan: entry.rowSpan,
          });
        }}
      >
        {citeInner}
      </button>
      {showHoverPeek ? (
        <div
          className="pointer-events-auto fixed z-[100] w-[min(20rem,calc(100vw-1rem))]"
          style={{ top: anchor.y, left: anchor.x }}
          role="tooltip"
          onMouseEnter={() => {
            clearLeaveTimer();
            setHover(true);
          }}
          onMouseLeave={scheduleHoverOff}
        >
          <CitationHoverPeek entry={entry} sqlVerification={sqlVerification} />
        </div>
      ) : null}
    </>
  );
}

function CitationSourcesFooter({
  citations,
  hidden,
  onCitationClick,
  sqlVerification,
}: {
  citations: MessageCitation[];
  hidden: ReadonlySet<number>;
  onCitationClick?: (info: CitationClickInfo) => void;
  sqlVerification?: SqlVerification;
}) {
  const { t } = useTranslation("common");
  return (
    <div
      className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-solid border-[var(--border-subtle)] pt-3"
      aria-label={t("chat.citation.retrievedSources", "Retrieved sources")}
    >
      <span
        className="text-small font-medium leading-4 text-[var(--text-secondary)]"      >
        {t("chat.citation.sources", "Sources")}
      </span>
      {citations.map((_, index) =>
        hidden.has(index + 1) ? null : (
          <ChatCitationMark
            key={index}
            n={index + 1}
            citations={citations}
            onCitationClick={onCitationClick}
            sqlVerification={sqlVerification}
          />
        ),
      )}
    </div>
  );
}

function CitationImageRow({
  images,
  onCitationClick,
}: {
  images: PlacedCitationImage[];
  onCitationClick?: (info: CitationClickInfo) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div
      className="my-3 flex flex-wrap gap-3"
      aria-label={t("chat.citation.figures", "Figures from cited sources")}
    >
      {images.map((image) => {
        const caption = t("chat.citation.imageCaption", "{{filename}} · p.{{page}}", {
          filename: image.filename,
          page: image.page,
        });
        const src = documentImageSrc(image.documentId, image.imageId);
        return (
          <figure key={image.imageId} className="m-0 flex max-w-full flex-col gap-1">
            <button
              type="button"
              className="block cursor-zoom-in border-0 bg-transparent p-0"
              aria-label={t("chat.citation.openImage", "Open {{caption}} in the document", {
                caption,
              })}
              onClick={() =>
                onCitationClick?.({
                  documentId: image.documentId,
                  highlightPhrase: "",
                  filename: image.filename,
                  pageTarget: {
                    page: image.page,
                    boxes:
                      image.x0 != null && image.y0 != null && image.x1 != null && image.y1 != null
                        ? [{ x0: image.x0, y0: image.y0, x1: image.x1, y1: image.y1 }]
                        : [],
                  },
                })
              }
            >
              <img
                src={src}
                alt={caption}
                loading="lazy"
                className="max-h-[220px] max-w-full rounded-md border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] object-contain"
              />
            </button>
            <figcaption className="truncate text-small leading-4 text-[var(--text-secondary)]">
              {caption}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

/** Assistant markdown with [n] citations — cite tokens are split out before Markdown parsing. */
export function ChatAssistantMarkdown({
  content,
  citations,
  onCitationClick,
  sqlVerification,
}: {
  content: string;
  citations?: MessageCitation[];
  onCitationClick?: (info: CitationClickInfo) => void;
  sqlVerification?: SqlVerification;
}) {
  const { text, spans, hidden } = dedupeCitationMarks(
    expandBracketCitationLists(content),
    citations,
  );
  const blocks = splitImageMarkers(text, citations);
  let markIndex = 0;
  const showSourcesFooter =
    Boolean(citations?.length) && !assistantContentHasInlineCitations(content);
  return (
    <div className="min-w-0 break-words text-sm leading-relaxed text-inherit">
      {blocks.map((block, b) => {
        const segments = segmentAssistantContent(block.text);
        return (
          <Fragment key={b}>
            {segments.map((seg, i) =>
              seg.kind === "md" ? (
                <MarkdownChunk key={i} text={seg.text} />
              ) : (
                <span key={i} className="inline align-baseline">
                  {needsSpaceBeforeCitation(segments, i) ? " " : null}
                  <ChatCitationMark
                    n={seg.n}
                    citations={citations}
                    span={spans[markIndex++]}
                    onCitationClick={onCitationClick}
                    sqlVerification={sqlVerification}
                  />
                </span>
              ),
            )}
            {block.images.length ? <CitationImageRow images={block.images} onCitationClick={onCitationClick} /> : null}
          </Fragment>
        );
      })}
      {showSourcesFooter && citations ? (
        <CitationSourcesFooter
          citations={citations}
          hidden={hidden}
          onCitationClick={onCitationClick}
          sqlVerification={sqlVerification}
        />
      ) : null}
    </div>
  );
}
