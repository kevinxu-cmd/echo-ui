import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { pagesToMount } from "~/utils/citation-spans";
import { placeTextLayer, type TextLayer } from "~/utils/page-text-layer";
import { pageAtOffset, renderScale, type PdfPageUrls } from "~/utils/pdf-page-viewer";

export type HighlightBox = { x0: number; y0: number; x1: number; y1: number };

export type PdfHighlight = { page: number; boxes: HighlightBox[] };

type PageSize = { width: number; height: number };

const BOX_PADDING = 2;
const PAGE_WIDTH = 900;
const TEXT_LAYER_FONT = "sans-serif";

const pct = (value: number, whole: number) => `${(value / (whole || 1)) * 100}%`;

function PageTextLayer({ url }: { url: string }) {
  const [layer, setLayer] = useState<TextLayer | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<TextLayer>) : null))
      .then((data) => setLayer(data))
      .catch(() => undefined);
    return () => controller.abort();
  }, [url]);

  const words = useMemo(() => {
    if (!layer?.words.length) return [];
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return [];
    context.font = `100px ${TEXT_LAYER_FONT}`;
    return placeTextLayer(layer, (text) => context.measureText(text).width / 100);
  }, [layer]);

  if (!words.length) return null;
  return (
    <div
      data-testid="pdf-text-layer"
      className="absolute inset-0 overflow-hidden leading-none text-transparent select-text"
      style={{ containerType: "size", fontFamily: TEXT_LAYER_FONT }}
    >
      {words.map((word, index) => (
        <Fragment key={index}>
          <span
            className="absolute origin-top-left cursor-text whitespace-pre"
            style={{
              left: word.left,
              top: word.top,
              fontSize: word.fontSize,
              transform: `scaleX(${word.scaleX})`,
            }}
          >
            {word.text}
          </span>
          {word.breakAfter ? <br /> : null}
        </Fragment>
      ))}
    </div>
  );
}

export function PdfPageViewer({
  urls,
  title,
  initialPage = 1,
  highlight = null,
  highlightPending = false,
  zoom = 1,
}: {
  urls: PdfPageUrls;
  title: string;
  initialPage?: number | null;
  highlight?: PdfHighlight | null;
  highlightPending?: boolean;
  zoom?: number;
}) {
  const { t } = useTranslation("common");
  const [sizes, setSizes] = useState<PageSize[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [mounted, setMounted] = useState<Set<number>>(() => new Set());
  const [current, setCurrent] = useState(1);
  const [ready, setReady] = useState(false);
  const [dpr, setDpr] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const visible = useRef<Set<number>>(new Set());
  const positioned = useRef(false);

  useEffect(() => {
    setDpr(window.devicePixelRatio || 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setSizes(null);
    setFailed(false);
    setReady(false);
    setMounted(new Set());
    positioned.current = false;
    fetch(urls.sizesUrl, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(res.statusText);
        return res.json() as Promise<{ pages: PageSize[] }>;
      })
      .then((data) => setSizes(data.pages))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [urls.sizesUrl]);

  const total = sizes?.length ?? 0;
  const target = Math.min(Math.max(1, highlight?.page ?? initialPage ?? 1), Math.max(total, 1));

  useLayoutEffect(() => {
    const root = scrollRef.current;
    if (!root || !total || positioned.current || highlightPending) return;
    const el = pageRefs.current[target - 1];
    if (!el) return;
    positioned.current = true;
    setMounted(pagesToMount(new Set(), target, target, total));
    setCurrent(target);
    const box = highlight?.page === target ? highlight.boxes[0] : undefined;
    const size = sizes?.[target - 1];
    const offset = box && size ? (box.y0 / (size.height || 1)) * el.offsetHeight : 0;
    root.scrollTop = Math.max(0, el.offsetTop + offset - (box ? root.clientHeight / 3 : 16));
    setReady(true);
  }, [highlight, highlightPending, sizes, target, total]);

  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    if (zoomRef.current === zoom) return;
    zoomRef.current = zoom;
    const root = scrollRef.current;
    const el = pageRefs.current[current - 1];
    if (root && el) root.scrollTop = el.offsetTop - 16;
  }, [zoom, current]);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root || !total || !ready) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const page = Number((entry.target as HTMLElement).dataset.page);
          if (entry.isIntersecting) visible.current.add(page);
          else visible.current.delete(page);
        }
        if (!visible.current.size) return;
        const first = Math.min(...visible.current);
        const last = Math.max(...visible.current);
        setMounted((prev) => pagesToMount(prev, first, last, total));
      },
      { root },
    );
    for (const el of pageRefs.current) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [total, ready]);

  const onScroll = useCallback(() => {
    const root = scrollRef.current;
    if (!root) return;
    const tops = pageRefs.current.map((el) => el?.offsetTop ?? Number.POSITIVE_INFINITY);
    setCurrent(pageAtOffset(tops, root.scrollTop + root.clientHeight / 3));
  }, []);

  const scale = renderScale(dpr, zoom);

  if (failed) {
    return (
      <div className="flex min-h-0 w-full flex-1 items-center justify-center p-8">
        <p className="text-center text-body text-[var(--text-disabled)]">
          {t("pdfViewer.loadFailed", "Couldn't load the pages of this PDF.")}
        </p>
      </div>
    );
  }

  if (!sizes) {
    return (
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <Loader2 className="size-8 animate-spin text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        <span className="sr-only">{t("dataroom.loadingPreview", "Loading preview")}</span>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      onScroll={onScroll}
      tabIndex={0}
      role="region"
      aria-label={title}
      data-testid="pdf-page-viewer"
      className="relative min-h-0 w-full flex-1 overflow-auto p-4 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
    >
      {total ? (
        <div
          data-testid="pdf-page-indicator"
          aria-live="polite"
          className="sticky top-0 left-0 z-10 ml-auto w-fit rounded-full bg-[var(--bg-tertiary)] px-3 py-1 text-small text-[var(--text-secondary)] shadow"
        >
          {t("pdfViewer.indicator", "p. {{page}} / {{total}}", { page: current, total })}
        </div>
      ) : null}
      <div
        className="mx-auto flex flex-col gap-4"
        style={{ width: `min(${PAGE_WIDTH * zoom}px, ${100 * zoom}%)` }}
      >
        {sizes.map((size, index) => {
          const page = index + 1;
          const boxes = highlight?.page === page ? highlight.boxes : [];
          return (
            <div
              key={page}
              ref={(el) => {
                pageRefs.current[index] = el;
              }}
              data-page={page}
              className="relative w-full bg-white shadow-xl"
              style={{ aspectRatio: `${size.width} / ${size.height}` }}
            >
              {mounted.has(page) ? (
                <img
                  src={urls.pageUrl(page, scale)}
                  alt={t("pdfViewer.pageAlt", "Page {{page}}", { page })}
                  className="absolute inset-0 block size-full"
                />
              ) : null}
              {boxes.map((box, boxIndex) => (
                <div
                  key={boxIndex}
                  data-testid="pdf-highlight-box"
                  className="pointer-events-none absolute rounded-sm bg-[rgba(250,204,21,0.38)] mix-blend-multiply"
                  style={{
                    left: pct(box.x0 - BOX_PADDING, size.width),
                    top: pct(box.y0 - BOX_PADDING, size.height),
                    width: pct(box.x1 - box.x0 + 2 * BOX_PADDING, size.width),
                    height: pct(box.y1 - box.y0 + 2 * BOX_PADDING, size.height),
                  }}
                />
              ))}
              {mounted.has(page) ? <PageTextLayer url={urls.textUrl(page)} /> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
