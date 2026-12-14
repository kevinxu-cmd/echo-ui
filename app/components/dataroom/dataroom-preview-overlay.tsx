import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import ReactMarkdown from "react-markdown";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileSearch,
  FileText,
  LayoutGrid,
  Loader2,
  Minus,
  MoreVertical,
  Printer,
  X,
  ZoomIn,
} from "lucide-react";
import type { DataroomFile, DataroomPreviewMode, PreviewFile } from "~/components/dataroom/dataroom-data";
import {
  ImageReviewAlert,
  ImageReviewDialog,
  readDismissedReview,
  useDocumentImages,
  writeDismissedReview,
} from "~/components/dataroom/image-review";
import {
  fileIngestStatus,
  getIngestSnapshot,
  getServerIngestSnapshot,
  reextractDocument,
  subscribeIngest,
} from "~/components/dataroom/dataroom-jobs";
import {
  DocumentTextDialog,
  useDocumentPagesStatus,
} from "~/components/dataroom/document-text";
import { canReextract } from "~/components/dataroom/dataroom-resource-menu";
import { SheetMarkdownTables, useSheetList } from "~/components/dataroom/sheet-grid";
import { SheetView } from "~/components/dataroom/sheet-view";
import { Button } from "~/components/ui/atoms/button";
import {
  CitationPageHighlight,
  type CitationSpanTarget,
} from "~/components/dataroom/citation-page-highlight";
import { PdfPageViewer } from "~/components/dataroom/pdf-page-viewer";
import { documentPdfUrls, type PdfPageUrls } from "~/utils/pdf-page-viewer";
import { toast } from "~/components/ui/organisms/toaster";
import { priorityDocumentReviewed } from "~/lib/priority-store";
import type { DocumentImage } from "~/lib/document-images";
import { fileKindFromName } from "~/components/dataroom/dataroom-data";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Document canvas: one body size/weight; headings only add vertical rhythm (no bold/size jumps). */
const MD_PAGE_BASE =
  "[&_a]:text-[var(--accent-blue)] [&_a]:underline [&_code]:rounded [&_code]:bg-[var(--bg-tertiary)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:tracking-mono [&_code]:text-[0.9em] [&_h1]:mb-3 [&_h1]:mt-6 [&_h1]:text-body [&_h1]:font-normal [&_h1]:leading-relaxed [&_h1]:first:mt-0 [&_h2]:mb-2 [&_h2]:mt-5 [&_h2]:text-body [&_h2]:font-normal [&_h2]:leading-relaxed [&_h2]:first:mt-0 [&_h3]:mb-2 [&_h3]:mt-4 [&_h3]:text-body [&_h3]:font-normal [&_h3]:leading-relaxed [&_img]:my-4 [&_img]:max-h-[480px] [&_img]:max-w-full [&_img]:rounded-lg [&_img]:object-contain [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:my-3 [&_p]:text-justify [&_pre]:my-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-[var(--bg-tertiary)] [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre]:font-mono [&_pre]:tracking-mono [&_pre]:text-small [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[var(--border-default)] [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:border-[var(--border-default)] [&_th]:bg-[var(--bg-secondary)] [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:font-normal [&_ul]:list-disc [&_ul]:pl-6";

/**
 * Stable reference required: a new `components` object each render makes ReactMarkdown reconcile
 * aggressively and drop imperative DOM (e.g. citation `<mark>`), killing the highlight animation.
 */
const DATAROOM_PREVIEW_MD_COMPONENTS = {
  h1: ({ children }: { children?: ReactNode }) => <h1>{children}</h1>,
  h2: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
  h3: ({ children }: { children?: ReactNode }) => <h3>{children}</h3>,
  p: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
  li: ({ children }: { children?: ReactNode }) => <li>{children}</li>,
  strong: ({ children }: { children?: ReactNode }) => (
    <span className="font-normal">{children}</span>
  ),
  a: ({ href, children }: { href?: string; children?: ReactNode }) => (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
  img: ({ src, alt }: { src?: string; alt?: string }) => (
    <img src={src} alt={alt ?? "Document image"} loading="lazy" />
  ),
  table: ({ children }: { children?: ReactNode }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

/** Same typography as the dataroom document canvas (serif body + MD_PAGE_BASE). */
export const DataroomDocumentMarkdown = memo(function DataroomDocumentMarkdown({ text }: { text: string }) {
  return (
    <div
      className={`${MD_PAGE_BASE} font-serif text-body leading-relaxed text-[var(--text-primary)]`}
    >
      <ReactMarkdown components={DATAROOM_PREVIEW_MD_COMPONENTS}>{text}</ReactMarkdown>
    </div>
  );
});

export type CitationSheet = {
  sourceFormat: string | null;
  number: number | null;
  highlightCells?: [number, string][];
};

type DataroomPreviewOverlayProps = {
  file: PreviewFile | null;
  /** Presigned URL for stored originals (PDF, images, …). */
  downloadUrl?: string | null;
  /** How to render `downloadUrl` when set; markdown uses `file.content`. */
  previewMode?: DataroomPreviewMode;
  onClose: () => void;
  /** Close the file tab only (stay in dataroom). Used for folder tab / tab X; defaults to onClose. */
  onClearFilePreview?: () => void;
  onSelectFile: (file: DataroomFile) => void;
  /** When set, first occurrence is wrapped in a highlight after the document renders (e.g. citation deep-link). */
  citationHighlightPhrase?: string | null;
  /** 1-based PDF page to open when previewing a stored PDF (citation deep-link). */
  pdfInitialPage?: number | null;
  citationSpan?: CitationSpanTarget | null;
  documentId?: string | null;
  pdfUrls?: PdfPageUrls | null;
  citationSheet?: CitationSheet | null;
  /** First tab label (e.g. Dataroom). */
  rootTabLabel: string;
  /** First tab href without `?file=` (clears file preview). */
  rootTabHref: string;
  /** Files used for prev/next in the preview chrome. */
  navigationFiles: readonly DataroomFile[];
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Match phrase against rendered markdown text: ReactMarkdown often joins lines with `\n`
 * inside a block, while source excerpts use spaces - `indexOf` then misses. Whitespace-
 * flexible matching keeps ranges aligned with the real DOM for `surroundContents`.
 */
function unwrapCitationHighlights(container: HTMLElement) {
  container.querySelectorAll("mark.dataroom-citation-highlight").forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
  });
}

function wrapFirstTextOccurrenceInMark(container: HTMLElement, phrase: string): boolean {
  const trimmed = phrase.trim();
  if (!trimmed) return false;

  const texts: Text[] = [];
  const w = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    texts.push(w.currentNode as Text);
  }

  let flat = "";
  const nodeStarts: { node: Text; start: number }[] = [];
  for (const t of texts) {
    const c = t.textContent ?? "";
    nodeStarts.push({ node: t, start: flat.length });
    flat += c;
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const re = new RegExp(tokens.map(escapeRegExp).join("\\s+"));
  const match = re.exec(flat);
  if (!match) return false;
  const i = match.index;
  const j = i + match[0].length;

  function resolveOffset(offset: number): { node: Text; o: number } {
    for (const { node, start } of nodeStarts) {
      const len = (node.textContent ?? "").length;
      const end = start + len;
      if (offset >= start && offset < end) {
        return { node, o: offset - start };
      }
      if (offset === end && len > 0) {
        return { node, o: len };
      }
    }
    const last = texts[texts.length - 1];
    if (!last) return { node: texts[0]!, o: 0 };
    return { node: last, o: (last.textContent ?? "").length };
  }

  try {
    const start = resolveOffset(i);
    const end = resolveOffset(j);
    const range = document.createRange();
    range.setStart(start.node, start.o);
    range.setEnd(end.node, end.o);
    const mark = document.createElement("mark");
    mark.className = "dataroom-citation-highlight";
    range.surroundContents(mark);
    mark.scrollIntoView({ block: "center", behavior: "smooth" });
    return true;
  } catch {
    return false;
  }
}

function iconBtnClass(disabled?: boolean) {
  return [
    "flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--text-primary)] transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
    disabled
      ? "cursor-not-allowed opacity-40"
      : "cursor-pointer hover:bg-[var(--bg-tertiary)] active:bg-[var(--bg-secondary)]",
  ].join(" ");
}

type StoredImagePreviewProps = {
  downloadUrl: string;
  fileName: string;
  onFallbackToMarkdown: () => void;
};

/** Fetch stored bytes through the same-origin proxy and render via blob URL (CSP-safe). */
function StoredImagePreview({ downloadUrl, fileName, onFallbackToMarkdown }: StoredImagePreviewProps) {
  const { t } = useTranslation("common");
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setBlobUrl(null);
    setError(null);

    void (async () => {
      try {
        const response = await fetch(downloadUrl, { credentials: "include" });
        if (!response.ok) {
          if (!cancelled) {
            setError(`Original preview unavailable (${response.status}).`);
          }
          return;
        }
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        if (!cancelled) setBlobUrl(objectUrl);
      } catch {
        if (!cancelled) setError("Original preview unavailable.");
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [downloadUrl]);

  if (error) {
    return (
      <div className="flex h-full max-h-full min-h-[400px] w-full max-w-[min(96vw,1200px)] flex-col items-center justify-center gap-4 overflow-hidden rounded-sm bg-[var(--bg-primary)] p-8 shadow-xl">
        <p className="text-center text-body text-[var(--text-disabled)]">{error}</p>
        <a
          href={downloadUrl}
          download={fileName}
          className="text-body font-medium text-[var(--accent-blue)] underline"
        >
          {t("dataroom.downloadOriginal", "Download original")}
        </a>
        <button
          type="button"
          className="text-small text-[var(--text-secondary)] underline"
          onClick={onFallbackToMarkdown}
        >
          {t("dataroom.showExtractedText", "Show extracted text instead")}
        </button>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className="flex h-full max-h-full min-h-[400px] w-full max-w-[min(96vw,1200px)] items-center justify-center rounded-sm bg-[var(--bg-secondary)] shadow-xl">
        <Loader2 className="size-8 animate-spin text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        <span className="sr-only">{t("dataroom.loadingPreview", "Loading preview")}</span>
      </div>
    );
  }

  return (
    <div className="flex h-full max-h-full min-h-0 w-full max-w-[min(96vw,1200px)] items-center justify-center overflow-hidden rounded-sm bg-[var(--bg-primary)] p-4 shadow-xl print:shadow-none">
      <img src={blobUrl} alt={fileName} className="max-h-full max-w-full object-contain" />
    </div>
  );
}

function saveFrom(url: string, fileName: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
}

/** Full-screen file preview overlay (modal) on top of the Dataroom page. */
export function DataroomPreviewOverlay({
  file,
  downloadUrl = null,
  previewMode = "markdown",
  onClose,
  onClearFilePreview,
  onSelectFile,
  citationHighlightPhrase = null,
  pdfInitialPage = null,
  citationSpan = null,
  documentId = null,
  pdfUrls = null,
  citationSheet = null,
  rootTabLabel,
  rootTabHref,
  navigationFiles,
}: DataroomPreviewOverlayProps) {
  const { t } = useTranslation("common");
  const clearFileOnly = onClearFilePreview ?? onClose;
  const titleId = useId();
  const [zoom, setZoom] = useState(1);
  const [storedPreviewFallback, setStoredPreviewFallback] = useState(false);
  const markdownBodyRef = useRef<HTMLDivElement>(null);

  const markdown = file?.content ?? "";
  const viewerUrls = useMemo(
    () => pdfUrls ?? (documentId ? documentPdfUrls(documentId) : null),
    [pdfUrls, documentId],
  );
  const pagesStatus = useDocumentPagesStatus(file ? (documentId ?? null) : null);
  const previewed = file ? navigationFiles.find((candidate) => candidate.id === file.id) : null;
  const spreadsheet = ["xlsx", "xls", "csv"].includes(
    (previewed?.sourceFormat ?? citationSheet?.sourceFormat ?? "").toLowerCase(),
  );
  const sheetList = useSheetList(
    documentId && spreadsheet && pagesStatus?.available ? documentId : null,
  );
  const sheets = sheetList.list && sheetList.list !== "error" ? sheetList.list : null;
  const gridPreview = Boolean(documentId && sheets && sheets.sheets.length > 0);
  const isPdfPreview =
    !gridPreview &&
    previewMode === "pdf" &&
    Boolean(downloadUrl) &&
    viewerUrls !== null &&
    !storedPreviewFallback;
  const useStoredImage = Boolean(downloadUrl) && previewMode === "image" && !storedPreviewFallback;
  const minZoom = isPdfPreview ? 0.5 : 0.85;
  const maxZoom = isPdfPreview ? 2.5 : 1.35;

  useEffect(() => {
    setStoredPreviewFallback(false);
  }, [file?.id, downloadUrl, citationSpan]);

  const { images, replaceImage, refresh: refreshImages } = useDocumentImages(
    file ? documentId : null,
  );
  const flaggedImages = useMemo(
    () => images?.items.filter((image) => image.needs_review) ?? [],
    [images],
  );
  const onImageUpdated = useCallback(
    (updated: DocumentImage) => {
      replaceImage(updated);
      if (!documentId || !images) return;
      const stillFlagged = images.items.some(
        (image) => image.id !== updated.id && image.needs_review,
      );
      priorityDocumentReviewed(documentId, !updated.needs_review && !stillFlagged);
    },
    [replaceImage, documentId, images],
  );
  const [review, setReview] = useState<{
    queue: DocumentImage[];
    index: number;
  } | null>(null);
  const [textOpen, setTextOpen] = useState(false);
  const [reextracting, setReextracting] = useState(false);
  const reextractable = previewed ? canReextract(previewed) : false;
  const canReextractHere = Boolean(pagesStatus?.canEdit && reextractable);
  const beforeGrids = Boolean(sheets && sheets.sheets.length === 0 && canReextractHere);
  let textAction: "text" | "reextract" | null = null;
  if (!documentId || !pagesStatus) textAction = null;
  else if (pagesStatus.available && spreadsheet) textAction = null;
  else if (pagesStatus.available) textAction = "text";
  else if (canReextractHere) textAction = "reextract";
  const reextract = () => {
    if (!documentId || !file) return;
    setReextracting(true);
    reextractDocument(documentId, file.name)
      .catch(() =>
        toast.error(
          t("dataroom.reextractFailed", "Couldn't start reading the file again. Try again."),
        ),
      )
      .finally(() => setReextracting(false));
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const reviewRequested = searchParams.get("review") === "1";
  const flaggedSignature = useMemo(
    () =>
      flaggedImages
        .map((image) => image.id)
        .sort()
        .join(","),
    [flaggedImages],
  );
  const [dismissedSignature, setDismissedSignature] = useState<string | null>(
    null,
  );

  useEffect(() => {
    setDismissedSignature(documentId ? readDismissedReview(documentId) : null);
  }, [documentId]);

  useEffect(() => {
    if (!reviewRequested || !images) return;
    if (flaggedImages.length > 0) setReview({ queue: flaggedImages, index: 0 });
    setSearchParams(
      (params) => {
        params.delete("review");
        return params;
      },
      { replace: true, preventScrollReset: true },
    );
  }, [reviewRequested, images, flaggedImages, setSearchParams]);
  const ingestSnapshot = useSyncExternalStore(
    subscribeIngest,
    getIngestSnapshot,
    getServerIngestSnapshot,
  );
  const ingestStatus = documentId
    ? fileIngestStatus(ingestSnapshot, documentId)
    : null;
  const reingesting =
    Boolean(images?.reingestPending) && ingestStatus !== "failed";

  useEffect(() => {
    setReview(null);
    setTextOpen(false);
  }, [file?.id]);

  const files = navigationFiles;
  const index = file ? files.findIndex((f) => f.id === file.id) : -1;
  const canPrev = index > 0;
  const canNext = index >= 0 && index < files.length - 1;

  useEffect(() => {
    setZoom(1);
  }, [file?.id]);

  useEffect(() => {
    if (!file) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [file]);

  /**
   * Citation highlight uses imperative DOM (`surroundContents`). If ReactMarkdown reconciles
   * again (unstable `components`, parent re-renders), the `<mark>` can disappear mid-CSS-pulse.
   * `DATAROOM_PREVIEW_MD_COMPONENTS` + `memo` on the markdown view fixes the common case; a
   * short `MutationObserver` catches any late clobber during the animation window.
   */
  useEffect(() => {
    if (!markdown || !citationHighlightPhrase?.trim()) {
      return;
    }
    const root = markdownBodyRef.current;
    if (!root) return;

    let cancelled = false;
    const phrase = citationHighlightPhrase;
    let applying = false;

    const apply = () => {
      if (cancelled || applying) return;
      applying = true;
      try {
        unwrapCitationHighlights(root);
        wrapFirstTextOccurrenceInMark(root, phrase);
      } finally {
        applying = false;
      }
    };

    const raf = { a: 0, b: 0 };
    raf.a = requestAnimationFrame(() => {
      raf.b = requestAnimationFrame(() => {
        if (cancelled) return;
        apply();
      });
    });

    const obs = new MutationObserver(() => {
      if (cancelled || applying) return;
      if (!root.querySelector("mark.dataroom-citation-highlight")) {
        requestAnimationFrame(() => {
          if (!cancelled) apply();
        });
      }
    });
    obs.observe(root, { childList: true, subtree: true });

    const obsStop = window.setTimeout(() => {
      obs.disconnect();
    }, 2600);

    return () => {
      cancelled = true;
      clearTimeout(obsStop);
      obs.disconnect();
      cancelAnimationFrame(raf.a);
      cancelAnimationFrame(raf.b);
      unwrapCitationHighlights(root);
    };
  }, [markdown, citationHighlightPhrase, file?.id, zoom]);

  const goPrev = useCallback(() => {
    if (!file || !canPrev) return;
    onSelectFile(files[index - 1]!);
  }, [file, canPrev, index, onSelectFile, files]);

  const goNext = useCallback(() => {
    if (!file || !canNext) return;
    onSelectFile(files[index + 1]!);
  }, [file, canNext, index, onSelectFile, files]);

  useEffect(() => {
    if (!file) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [file, onClose, goPrev, goNext]);

  if (!file) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col gap-1 p-2"
      style={{ background: "rgba(30, 41, 59, 0.8)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Header */}
      <div className="flex w-full shrink-0 items-center justify-between gap-3 rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-tertiary)] px-4 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] active:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            aria-label="Close preview"
          >
            <ChevronLeft className="size-5" strokeWidth={2} aria-hidden />
          </button>
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex size-8 shrink-0 items-center justify-center rounded bg-[var(--bg-secondary)]">
              <FileText className="size-5 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
            </div>
            <p
              id={titleId}
              className="truncate text-body font-medium text-[var(--text-primary)]"
            >
              {file.name}
            </p>
          </div>
        </div>

        <div className="hidden shrink-0 items-center gap-2 sm:flex">
          {!isPdfPreview ? (
            <div className="rounded-[10px] border border-solid border-[var(--border-subtle)] p-px">
              <Tooltip label={t("dataroom.availableAfterBackend", "Available after backend integration.")}>
                <button
                  type="button"
                  disabled
                  className="inline-flex cursor-not-allowed items-center gap-2 rounded-[8px] bg-[var(--bg-secondary)] px-4 py-1.5 text-body font-medium text-[var(--text-primary)] opacity-60 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <ExternalLink className="size-4 shrink-0" strokeWidth={2} aria-hidden />
                  {t("dataroom.openWith", "Open with")}
                </button>
              </Tooltip>
            </div>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1 sm:gap-2">
          {!isPdfPreview ? (
            <>
              <button type="button" className={iconBtnClass(true)} aria-label="Grid view" disabled>
                <LayoutGrid className="size-5" strokeWidth={2} aria-hidden />
              </button>
              <button
                type="button"
                className={iconBtnClass(false)}
                aria-label="Print"
                onClick={() => window.print()}
              >
                <Printer className="size-5" strokeWidth={2} aria-hidden />
              </button>
              <button
                type="button"
                className={iconBtnClass(false)}
                aria-label="Download"
                onClick={() => {
                  if (downloadUrl) {
                    window.open(downloadUrl, "_blank", "noopener");
                    return;
                  }
                  const blob = new Blob([file.content], { type: "text/markdown" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = file.name;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download className="size-5" strokeWidth={2} aria-hidden />
              </button>
              <button type="button" className={iconBtnClass(true)} aria-label="More actions" disabled>
                <MoreVertical className="size-5" strokeWidth={2} aria-hidden />
              </button>
            </>
          ) : null}
          {isPdfPreview && downloadUrl ? (
            <Button variant="outline" size="sm" onClick={() => saveFrom(downloadUrl, file.name)}>
              <Download className="size-4" strokeWidth={2} aria-hidden />
              {t("dataroom.downloadOriginal", "Download original")}
            </Button>
          ) : null}
          {citationSheet && gridPreview && documentId ? (
            <Button asChild variant="outline" size="sm">
              <Link to={`/dataroom?file=${encodeURIComponent(documentId)}`}>
                <ExternalLink className="size-4" strokeWidth={2} aria-hidden />
                {t("dataroom.openInDataroom", "Open in dataroom")}
              </Link>
            </Button>
          ) : null}
          {textAction === "text" ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setTextOpen(true)}
            >
              <FileSearch className="size-4" strokeWidth={2} aria-hidden />
              {t("dataroom.documentText.open", "Extracted text")}
            </Button>
          ) : documentId && textAction === "reextract" ? (
            <Button
              variant="outline"
              size="sm"
              disabled={reextracting}
              onClick={reextract}
            >
              <FileSearch className="size-4" strokeWidth={2} aria-hidden />
              {t("dataroom.reextract", "Read again")}
            </Button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="ml-1 flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-tertiary)]"
            aria-label="Close preview"
          >
            <X className="size-5" strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>

      {/* Tabs (Figma) - markdown/image only; PDF uses the embedded viewer chrome */}
      {!isPdfPreview ? (
        <div className="flex w-full shrink-0 flex-wrap items-stretch overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] border-b-0 bg-[var(--bg-tertiary)] px-2">
          <Link
            to={rootTabHref}
            onClick={clearFileOnly}
            className="flex min-w-[150px] items-center border-r border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-5 py-1.5 text-body font-medium text-[var(--text-muted)] transition-colors duration-base ease-out hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] active:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            {rootTabLabel}
          </Link>
          <div className="flex min-w-[150px] max-w-[min(220px,100%)] flex-1 items-center gap-2 bg-[var(--bg-primary)] px-5 py-2 sm:max-w-[220px] sm:flex-none">
            <Tooltip label={file.name}>
              <span
                className="min-w-0 flex-1 truncate text-body font-medium text-[var(--text-primary)]"
              >
                {file.name.replace(/\.[a-z0-9]+$/i, "")}
              </span>
            </Tooltip>
            <button
              type="button"
              onClick={clearFileOnly}
              className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              aria-label="Close tab"
            >
              <X className="size-3.5" strokeWidth={2} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {flaggedImages.length > 0 &&
      documentId &&
      !review &&
      !reingesting &&
      dismissedSignature !== flaggedSignature ? (
        <ImageReviewAlert
          count={flaggedImages.length}
          onReview={() => setReview({ queue: flaggedImages, index: 0 })}
          onDismiss={() => {
            writeDismissedReview(documentId, flaggedSignature);
            setDismissedSignature(flaggedSignature);
            toast(
              t(
                "dataroom.imageReview.dismissed",
                "Hidden here. It stays under Priority until the images are checked.",
              ),
            );
          }}
        />
      ) : null}

      {textOpen && documentId && file ? (
        <DocumentTextDialog
          documentId={documentId}
          fileName={file.name}
          onClose={() => setTextOpen(false)}
          onSaved={refreshImages}
        />
      ) : null}

      {review && documentId && images ? (
        <ImageReviewDialog
          key={review.queue.map((image) => image.id).join(",")}
          documentId={documentId}
          queue={review.queue}
          startIndex={review.index}
          canEdit={images.canEdit}
          contentVersion={images.contentVersion}
          onUpdated={onImageUpdated}
          onClose={() => setReview(null)}
        />
      ) : null}

      {/* Canvas */}
      <div
        className={`relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden ${
          isPdfPreview
            ? "rounded-[12px] bg-[var(--bg-secondary)]"
            : `rounded-b-[12px] rounded-t-none border border-t-0 border-solid border-[var(--border-subtle)] ${gridPreview ? "bg-[var(--bg-secondary)]" : "bg-[var(--text-primary)]"}`
        }`}
      >
        <div
          className={`relative flex min-h-0 flex-1 ${
            isPdfPreview ? "w-full min-w-0" : "items-center justify-center gap-4 px-4 py-6"
          }`}
        >
          {!isPdfPreview ? (
            <button
              type="button"
              onClick={goPrev}
              disabled={!canPrev}
              className="flex size-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--text-inverse)] shadow-lg disabled:cursor-not-allowed disabled:opacity-35"
              style={{ boxShadow: "0px 10px 15px rgba(0,0,0,0.1), 0px 4px 6px rgba(0,0,0,0.1)" }}
              aria-label="Previous file"
            >
              <ChevronLeft className="size-6" strokeWidth={2} aria-hidden />
            </button>
          ) : null}

          {gridPreview && documentId && sheets ? (
            <div className="flex min-h-0 min-w-0 w-full max-w-[min(96vw,1320px)] flex-1 flex-col self-stretch overflow-hidden rounded-[16px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-xl print:shadow-none">
              <SheetView
                key={documentId}
                documentId={documentId}
                list={citationSheet ? { ...sheets, can_edit: false } : sheets}
                initialSheet={citationSheet?.number ?? null}
                highlightCells={citationSheet?.highlightCells}
                onList={sheetList.setList}
                onReload={sheetList.reload}
              />
            </div>
          ) : isPdfPreview && citationSpan && documentId ? (
            <CitationPageHighlight
              documentId={documentId}
              span={citationSpan}
              title={file.name}
              zoom={zoom}
            />
          ) : isPdfPreview && viewerUrls ? (
            <PdfPageViewer urls={viewerUrls} title={file.name} initialPage={pdfInitialPage} zoom={zoom} />
          ) : useStoredImage && downloadUrl ? (
            <StoredImagePreview
              downloadUrl={downloadUrl}
              fileName={file.name}
              onFallbackToMarkdown={() => setStoredPreviewFallback(true)}
            />
          ) : (
            <div
              className="max-h-full min-h-0 w-full max-w-[min(96vw,1200px)] overflow-auto rounded-sm bg-[var(--bg-primary)] shadow-xl print:shadow-none"
              style={{ transform: `scale(${zoom})`, transformOrigin: "top center" }}
            >
              <div ref={markdownBodyRef} className="min-h-[400px] p-8 md:p-10">
                {markdown ? (
                  <>
                    {storedPreviewFallback || (previewMode !== "markdown" && !downloadUrl) ? (
                      <p className="mb-4 text-center text-body text-[var(--text-disabled)]">
                        {t("dataroom.originalUnavailableExtracted", "Original preview unavailable - showing extracted text.")}
                      </p>
                    ) : null}
                    {beforeGrids ? (
                      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
                        <p className="text-body text-[var(--text-secondary)]">
                          {t(
                            "dataroom.sheetGrid.beforeGrids",
                            "This spreadsheet was added before filtering and editing were available.",
                          )}
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={reextracting}
                          onClick={reextract}
                        >
                          <FileSearch className="size-4" strokeWidth={2} aria-hidden />
                          {t("dataroom.reextract", "Read again")}
                        </Button>
                      </div>
                    ) : null}
                    {spreadsheet || fileKindFromName(file.name) === "spreadsheet" ? (
                      <SheetMarkdownTables text={markdown} />
                    ) : (
                      <DataroomDocumentMarkdown text={markdown} />
                    )}
                  </>
                ) : previewMode !== "markdown" && !downloadUrl ? (
                  <p className="text-center text-body text-[var(--text-disabled)]">
                    {t("dataroom.originalUnavailable", "Original file preview unavailable.")}
                  </p>
                ) : (
                  <p className="text-center text-body text-[var(--text-disabled)]">{t("dataroom.nothingToPreview", "Nothing to preview.")}</p>
                )}
              </div>
            </div>
          )}

          {!isPdfPreview ? (
            <button
              type="button"
              onClick={goNext}
              disabled={!canNext}
              className="flex size-[52px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--text-primary)] text-[var(--text-inverse)] shadow-lg disabled:cursor-not-allowed disabled:opacity-35"
              style={{ boxShadow: "0px 10px 15px rgba(0,0,0,0.1), 0px 4px 6px rgba(0,0,0,0.1)" }}
              aria-label="Next file"
            >
              <ChevronRight className="size-6" strokeWidth={2} aria-hidden />
            </button>
          ) : null}
        </div>

        {!gridPreview ? (
          <div
            className="pointer-events-auto absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2.5 rounded-xl bg-[var(--text-primary)] px-4 py-1.5 text-[var(--text-inverse)] shadow-lg print:hidden"
            style={{ boxShadow: "0px 10px 15px rgba(0,0,0,0.1), 0px 4px 6px rgba(0,0,0,0.1)" }}
          >
            <button
              type="button"
              className="rounded p-1 text-[var(--text-inverse)] transition-colors duration-fast ease-out hover:bg-[color-mix(in_srgb,var(--text-inverse)_10%,transparent)] active:bg-[color-mix(in_srgb,var(--text-inverse)_20%,transparent)] disabled:opacity-40 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              aria-label="Zoom out"
              disabled={zoom <= minZoom}
              onClick={() => setZoom((z) => Math.max(minZoom, Math.round((z - 0.1) * 100) / 100))}
            >
              <Minus className="size-4" strokeWidth={2} aria-hidden />
            </button>
            <button
              type="button"
              className="rounded p-1 text-[var(--text-inverse)] transition-colors duration-fast ease-out hover:bg-[color-mix(in_srgb,var(--text-inverse)_10%,transparent)] active:bg-[color-mix(in_srgb,var(--text-inverse)_20%,transparent)] disabled:opacity-40 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              aria-label="Zoom in"
              disabled={zoom >= maxZoom}
              onClick={() => setZoom((z) => Math.min(maxZoom, Math.round((z + 0.1) * 100) / 100))}
            >
              <ZoomIn className="size-4" strokeWidth={2} aria-hidden />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
