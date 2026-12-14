import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "~/components/ui/atoms/badge";
import { Button } from "~/components/ui/atoms/button";
import { Spinner } from "~/components/ui/atoms/spinner";
import { Callout } from "~/components/ui/molecules/callout";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { FieldLabel } from "~/components/ui/molecules/field";
import { toast } from "~/components/ui/organisms/toaster";
import { subscribeIngestSettled } from "~/components/dataroom/dataroom-jobs";
import type {
  DocumentImage,
  DocumentImageList,
  DocumentImageReviewItem,
  DocumentImageTextBox,
} from "~/lib/document-images";
import { documentImageSrc } from "~/lib/document-images";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type DocumentImages = {
  canEdit: boolean;
  contentVersion: number;
  reingestPending: DocumentImageList["reingest_pending"];
  items: DocumentImage[];
};

const ZOOM_STEPS = [1, 1.5, 2, 3, 4];

export function useDocumentImages(documentId: string | null) {
  const [images, setImages] = useState<DocumentImages | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!documentId) return;
    return subscribeIngestSettled((settled) => {
      if (settled === documentId) setVersion((current) => current + 1);
    });
  }, [documentId]);

  useEffect(() => {
    setImages(null);
  }, [documentId]);

  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(
          `/api/document-images/${encodeURIComponent(documentId)}`,
        );
        if (!response.ok) return;
        const body = (await response.json()) as DocumentImageList;
        if (!cancelled) {
          setImages({
            canEdit: body.can_edit,
            contentVersion: body.content_version,
            reingestPending: body.reingest_pending,
            items: body.items,
          });
        }
      } catch {
        return;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documentId, version]);

  const replaceImage = useCallback((updated: DocumentImage) => {
    setImages((current) =>
      current
        ? {
            ...current,
            contentVersion: updated.content_version,
            items: current.items.map((item) =>
              item.id === updated.id ? updated : item,
            ),
          }
        : current,
    );
  }, []);

  const refresh = useCallback(() => setVersion((current) => current + 1), []);

  return { images, replaceImage, refresh };
}

const DISMISSED_KEY = "echo.imageReview.dismissed";

export function readDismissedReview(documentId: string): string | null {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    return raw
      ? ((JSON.parse(raw) as Record<string, string>)[documentId] ?? null)
      : null;
  } catch {
    return null;
  }
}

export function writeDismissedReview(
  documentId: string,
  signature: string,
): void {
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    const current = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    window.localStorage.setItem(
      DISMISSED_KEY,
      JSON.stringify({ ...current, [documentId]: signature }),
    );
  } catch {
    return;
  }
}

export function ImageReviewAlert({
  count,
  onReview,
  onDismiss,
}: {
  count: number;
  onReview: () => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div
      role="status"
      className="flex w-full shrink-0 items-center gap-3 rounded-[12px] border border-solid border-[var(--accent-yellow-tint)] bg-[color-mix(in_srgb,var(--accent-yellow-tint)_60%,var(--bg-primary))] px-4 py-2.5"
    >
      <Lucide.AlertTriangle
        className="size-4 shrink-0 text-[var(--accent-dark-yellow)]"
        strokeWidth={2}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-body font-medium text-[var(--text-primary)]">
          {t("dataroom.imageReview.alertTitle", {
            count,
            defaultValue_one: "{{count}} image may have been misread",
            defaultValue_other: "{{count}} images may have been misread",
          })}
        </p>
        <p className="text-small text-[var(--text-secondary)]">
          {t(
            "dataroom.imageReview.alertBody",
            "Check the text against the image so search and answers use the right values.",
          )}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={onReview}>
        {t("dataroom.imageReview.alertAction", "Review")}
      </Button>
      <Button
        variant="secondary"
        size="icon"
        aria-label={t("dataroom.imageReview.dismiss", "Dismiss")}
        onClick={onDismiss}
        className="size-7 shrink-0 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <Lucide.X className="size-4" strokeWidth={2} aria-hidden />
      </Button>
    </div>
  );
}

function SourceBadge({ image }: { image: DocumentImage }) {
  const { t } = useTranslation("common");
  if (image.text_source === "user") {
    return (
      <Badge variant="success" size="sm">
        {t("dataroom.imageReview.sourceUser", "Corrected")}
      </Badge>
    );
  }
  if (image.text_source === "llm") {
    return (
      <Badge variant="info" size="sm">
        <Lucide.Sparkles className="size-3" strokeWidth={2} aria-hidden />
        {t("dataroom.imageReview.sourceLlm", "Re-read by AI")}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" size="sm">
      {t("dataroom.imageReview.sourceOcr", "Scan")}
    </Badge>
  );
}

function normalize(text: string): string {
  return text
    .replace(/\[unreadable\]/gi, "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function bigrams(text: string): string[] {
  return Array.from({ length: Math.max(text.length - 1, 0) }, (_, i) =>
    text.slice(i, i + 2),
  );
}

function counts(grams: string[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const gram of grams) out.set(gram, (out.get(gram) ?? 0) + 1);
  return out;
}

function dice(
  left: Map<string, number>,
  leftSize: number,
  right: string[],
): number {
  if (!leftSize || !right.length) return 0;
  let shared = 0;
  for (const [gram, count] of counts(right))
    shared += Math.min(count, left.get(gram) ?? 0);
  return (2 * shared) / (leftSize + right.length);
}

function windowScore(needle: string, line: string): number {
  const grams = needle.length <= 6 ? (text: string) => [...text] : bigrams;
  const needleGrams = grams(needle);
  const needleCounts = counts(needleGrams);
  if (line.length <= needle.length)
    return dice(needleCounts, needleGrams.length, grams(line));
  let best = 0;
  for (let i = 0; i + needle.length <= line.length; i += 1) {
    best = Math.max(
      best,
      dice(
        needleCounts,
        needleGrams.length,
        grams(line.slice(i, i + needle.length)),
      ),
    );
  }
  return best;
}

function similarity(needle: string, line: string): number {
  if (!needle || !line) return 0;
  if (needle.length >= 2 && line.includes(needle)) {
    return 1.25 + (needle.length / line.length) * 0.5;
  }
  if (
    line.length >= 2 &&
    needle.includes(line) &&
    line.length / needle.length >= 0.5
  ) {
    return 1 + (line.length / needle.length) * 0.5;
  }
  return windowScore(needle, line);
}

export function locateReviewItem(
  item: DocumentImageReviewItem,
  boxes: DocumentImageTextBox[],
): DocumentImageTextBox | null {
  const needle = normalize(item.text);
  if (needle.length < 2) return null;
  let best: DocumentImageTextBox | null = null;
  let bestScore = 0.65;
  for (const box of boxes) {
    const score = similarity(needle, normalize(box.text));
    if (score > bestScore) {
      best = box;
      bestScore = score;
    }
  }
  return best;
}

type Box = DocumentImageTextBox["box"];

function usable(box: Box | null | undefined): box is Box {
  return (
    box != null &&
    box[2] - box[0] >= 0.003 &&
    box[3] - box[1] >= 0.003 &&
    box[0] < 1 &&
    box[1] < 1
  );
}

export function placeReviewItem(
  item: DocumentImageReviewItem,
  boxes: DocumentImageTextBox[],
): Box | null {
  if (usable(item.box)) return item.box;
  for (const text of [item.text, item.ocr]) {
    if (!text) continue;
    const found = locateReviewItem({ ...item, text }, boxes);
    if (found) return found.box;
  }
  return null;
}

export function itemsToCheck(
  items: DocumentImageReviewItem[],
): DocumentImageReviewItem[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (item.kind === "uncertain" && !/\d/.test(item.text)) return false;
    if (item.kind !== "unreadable" && seen.has(item.text)) return false;
    seen.add(item.text);
    return true;
  });
}

export type ImageMarker = { number: number; box: DocumentImageTextBox["box"] };

function ReviewItemChip({
  item,
  number,
  active,
  onSelect,
  onHover,
}: {
  item: DocumentImageReviewItem;
  number: number;
  active: boolean;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
}) {
  const { t } = useTranslation("common");
  const label = {
    uncertain: t("dataroom.imageReview.itemUncertain", "Unsure"),
    mismatch: t("dataroom.imageReview.itemMismatch", "Scan disagrees"),
    unreadable: t("dataroom.imageReview.itemUnreadable", "Unreadable"),
  }[item.kind];
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
        className={cn(
          "flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          active && "bg-[var(--bg-primary)]",
        )}
      >
        <span
          className={cn(
            // bg-primary ink: white on the dark yellow in light mode, near-black on the light yellow in dark.
            "mt-px flex size-4 shrink-0 items-center justify-center rounded-full text-caption font-semibold tabular-nums text-[var(--bg-primary)]",
            active
              ? "bg-[var(--accent-orange)]"
              : "bg-[var(--accent-dark-yellow)]",
          )}
          aria-hidden
        >
          {number}
        </span>
        <span className="sr-only">
          {t("dataroom.imageReview.markedOnImage", {
            number,
            defaultValue: "Marked {{number}} on the image",
          })}
          , {label}:
        </span>
        <span className="min-w-0 flex-1">
          <span className="font-[family-name:var(--font-mono)] text-small font-medium text-[var(--text-primary)]">
            {item.text}
          </span>
          {item.kind === "mismatch" && item.ocr ? (
            <span className="block text-small text-[var(--text-secondary)]">
              {t("dataroom.imageReview.scanRead", {
                value: item.ocr,
                defaultValue: "Scan read {{value}}",
              })}
            </span>
          ) : item.note ? (
            <span className="block text-small text-[var(--text-secondary)]">
              {item.note}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

export function ImagePane({
  src,
  alt,
  markers,
  active,
}: {
  src: string;
  alt: string;
  markers: ImageMarker[];
  active: number | null;
}) {
  const { t } = useTranslation("common");
  const [step, setStep] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  // Bumped by Try again: a new <img> element asks for the picture afresh.
  const [attempt, setAttempt] = useState(0);
  const [ratio, setRatio] = useState<number | null>(null);
  const [fitWidth, setFitWidth] = useState<number | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLSpanElement>(null);
  const zoom = ZOOM_STEPS[step]!;

  useEffect(() => {
    setStep(0);
    setLoaded(false);
    setFailed(false);
    setRatio(null);
  }, [src]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !ratio) return;
    const measure = () => {
      const width = scroller.clientWidth - 24;
      const height = scroller.clientHeight - 24;
      setFitWidth(Math.max(0, Math.min(width, height * ratio)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [ratio]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    const marker = activeRef.current;
    const frame = marker?.offsetParent as HTMLElement | null;
    if (active === null || step === 0 || !scroller || !marker || !frame) return;
    scroller.scrollTo({
      left:
        frame.offsetLeft +
        marker.offsetLeft +
        marker.offsetWidth / 2 -
        scroller.clientWidth / 2,
      top:
        frame.offsetTop +
        marker.offsetTop +
        marker.offsetHeight / 2 -
        scroller.clientHeight / 2,
      behavior: "smooth",
    });
  }, [active, step]);

  return (
    <div className="relative flex min-h-0 flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
      <div
        ref={scrollerRef}
        className="relative min-h-0 flex-1 overflow-auto p-3"
      >
        {failed ? (
          <EmptyState
            role="alert"
            className="h-full"
            icon={<Lucide.ImageOff />}
            title={t("dataroom.imageReview.loadFailed", "Couldn't load this image")}
            actions={
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFailed(false);
                  setLoaded(false);
                  setAttempt((n) => n + 1);
                }}
              >
                {t("dataroom.imageReview.tryAgain", "Try again")}
              </Button>
            }
          />
        ) : !loaded ? (
          <div className="flex h-full items-center justify-center">
            <Spinner label={t("dataroom.imageReview.loading", "Loading image")} className="size-6 text-[var(--text-secondary)]" />
          </div>
        ) : null}
        <div
          className={cn("relative mx-auto", (!loaded || failed) && "hidden")}
          style={{
            width: step === 0 ? (fitWidth ?? "100%") : `${zoom * 100}%`,
          }}
        >
          <img
            key={attempt}
            src={src}
            alt={alt}
            onError={() => setFailed(true)}
            onLoad={(event) => {
              const image = event.currentTarget;
              setRatio(image.naturalWidth / Math.max(image.naturalHeight, 1));
              setLoaded(true);
            }}
            className="block h-auto w-full"
          />
          {markers.map((marker) => {
            const [x0, y0, x1, y1] = marker.box;
            const isActive = marker.number === active;
            return (
              <span
                key={marker.number}
                ref={isActive ? activeRef : undefined}
                aria-hidden
                className={cn(
                  "pointer-events-none absolute rounded-[3px] border-2 border-solid transition-[background-color,border-color,box-shadow] duration-fast ease-out",
                  isActive
                    ? "z-10 border-[var(--accent-orange)] bg-[color-mix(in_srgb,var(--accent-orange)_18%,transparent)] shadow-[0_0_0_9999px_rgba(0,0,0,0.25)]"
                    : "border-[var(--accent-dark-yellow)] bg-[color-mix(in_srgb,var(--accent-yellow)_14%,transparent)]",
                )}
                style={{
                  left: `${Math.max(0, x0 - 0.006) * 100}%`,
                  top: `${Math.max(0, y0 - 0.008) * 100}%`,
                  width: `${(Math.min(1, x1 + 0.006) - Math.max(0, x0 - 0.006)) * 100}%`,
                  height: `${(Math.min(1, y1 + 0.008) - Math.max(0, y0 - 0.008)) * 100}%`,
                }}
              >
                <span
                  className={cn(
                    "absolute -left-2 -top-2 flex size-4 items-center justify-center rounded-full text-caption font-semibold tabular-nums text-[var(--bg-primary)] shadow-elevation-1",
                    isActive
                      ? "bg-[var(--accent-orange)]"
                      : "bg-[var(--accent-dark-yellow)]",
                  )}
                >
                  {marker.number}
                </span>
              </span>
            );
          })}
        </div>
      </div>
      {/* Nothing to zoom when the picture did not load. */}
      <div
        hidden={failed}
        className="absolute bottom-3 right-3 flex items-center gap-1 rounded-md border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-1 shadow-elevation-1"
      >
        <Button
          variant="secondary"
          size="icon"
          className="size-7"
          aria-label={t("dataroom.imageReview.zoomOut", "Zoom out")}
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
        >
          <Lucide.ZoomOut className="size-4" strokeWidth={2} aria-hidden />
        </Button>
        <span className="w-10 text-center text-small tabular-nums text-[var(--text-secondary)]">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          variant="secondary"
          size="icon"
          className="size-7"
          aria-label={t("dataroom.imageReview.zoomIn", "Zoom in")}
          disabled={step === ZOOM_STEPS.length - 1}
          onClick={() => setStep((s) => Math.min(ZOOM_STEPS.length - 1, s + 1))}
        >
          <Lucide.ZoomIn className="size-4" strokeWidth={2} aria-hidden />
        </Button>
        <Button
          variant="secondary"
          size="icon"
          className="size-7"
          aria-label={t("dataroom.imageReview.fit", "Fit to view")}
          disabled={step === 0}
          onClick={() => setStep(0)}
        >
          <Lucide.Maximize className="size-4" strokeWidth={2} aria-hidden />
        </Button>
      </div>
    </div>
  );
}

const MIRRORED_STYLES = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "letterSpacing",
  "lineHeight",
  "textTransform",
  "wordSpacing",
  "tabSize",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "overflowWrap",
  "wordBreak",
] as const;

function offsetTopInTextarea(
  textarea: HTMLTextAreaElement,
  index: number,
): number {
  const style = getComputedStyle(textarea);
  const mirror = document.createElement("div");
  for (const name of MIRRORED_STYLES) mirror.style[name] = style[name];
  mirror.style.position = "absolute";
  mirror.style.visibility = "hidden";
  mirror.style.left = "-9999px";
  mirror.style.top = "0";
  mirror.style.boxSizing = "border-box";
  mirror.style.width = `${textarea.clientWidth}px`;
  mirror.style.whiteSpace = "pre-wrap";
  mirror.textContent = textarea.value.slice(0, index);
  const caret = document.createElement("span");
  caret.textContent = "\u200b";
  mirror.appendChild(caret);
  document.body.appendChild(mirror);
  const top = caret.offsetTop;
  mirror.remove();
  return top;
}

function selectInTextarea(textarea: HTMLTextAreaElement, needle: string) {
  const start = textarea.value.indexOf(needle);
  textarea.focus();
  if (start < 0) return;
  textarea.setSelectionRange(start, start + needle.length);
  const top = offsetTopInTextarea(textarea, start);
  textarea.scrollTop = Math.max(0, top - textarea.clientHeight / 3);
}

export type ImageReviewDialogProps = {
  documentId: string;
  queue: DocumentImage[];
  startIndex?: number;
  canEdit: boolean;
  contentVersion: number;
  onUpdated: (image: DocumentImage) => void;
  onClose: () => void;
};

export function ImageReviewDialog({
  documentId,
  queue,
  startIndex = 0,
  canEdit,
  contentVersion,
  onUpdated,
  onClose,
}: ImageReviewDialogProps) {
  const { t } = useTranslation("common");
  const titleId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mounted, setMounted] = useState(false);
  const [index, setIndex] = useState(startIndex);
  const [items, setItems] = useState(queue);
  const current = items[index]!;
  const [draft, setDraft] = useState(current.text);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [baseVersion, setBaseVersion] = useState(contentVersion);
  const [stale, setStale] = useState(false);
  useEffect(() => setBaseVersion(contentVersion), [contentVersion]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [showOcr, setShowOcr] = useState(false);
  const [selectedMarker, setSelectedMarker] = useState<number | null>(null);
  const [hoveredMarker, setHoveredMarker] = useState<number | null>(null);
  const checks = useMemo(
    () =>
      itemsToCheck(current.review_items)
        .map((item) => ({
          item,
          box: placeReviewItem(item, current.text_boxes ?? []),
        }))
        .filter(
          (
            check,
          ): check is {
            item: DocumentImageReviewItem;
            box: ImageMarker["box"];
          } => check.box !== null,
        )
        .map((check, i) => ({ ...check, number: i + 1 })),
    [current.review_items, current.text_boxes],
  );
  const markers = useMemo<ImageMarker[]>(
    () => checks.map(({ number, box }) => ({ number, box })),
    [checks],
  );
  const activeMarker = hoveredMarker ?? selectedMarker;

  const editable = canEdit && current.editable;
  const dirty = editable && draft.trim() !== current.text.trim();
  const blank = draft.trim() === "";
  const total = items.length;
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(current.text);
    setError(null);
    setConfirmDiscard(false);
    setShowOcr(false);
    setSelectedMarker(null);
    setHoveredMarker(null);
  }, [current.id, current.text]);

  useEffect(() => {
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      textareaRef.current?.focus();
    });
    return () => {
      cancelAnimationFrame(raf);
      opener?.focus();
    };
  }, []);

  const requestClose = useCallback(() => {
    if (saving) return;
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }, [saving, dirty, onClose]);

  const reload = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/document-images/${encodeURIComponent(documentId)}`,
      );
      if (!response.ok) return;
      const body = (await response.json()) as DocumentImageList;
      const fresh = new Map(body.items.map((item) => [item.id, item]));
      setItems((all) => all.map((item) => fresh.get(item.id) ?? item));
      setDraft(fresh.get(current.id)?.text ?? current.text);
      setBaseVersion(body.content_version);
      setStale(false);
      setError(null);
    } catch {
      return;
    }
  }, [documentId, current.id, current.text]);

  const advance = useCallback(() => {
    if (index < total - 1) setIndex(index + 1);
    else onClose();
  }, [index, total, onClose]);

  const submit = useCallback(async () => {
    if (!editable || saving || confirmDiscard || (dirty && blank)) return;
    if (!dirty && !current.needs_review) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/document-images/${encodeURIComponent(documentId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageId: current.id,
            text: dirty ? draft : null,
            base_version: baseVersion,
          }),
        },
      );
      if (!response.ok) {
        const failure = (await response.json().catch(() => null)) as {
          detail?: string;
          code?: string;
        } | null;
        if (failure?.code === "content_version_conflict") {
          setStale(true);
          setError(
            t(
              "dataroom.documentText.stale",
              "This document changed after you opened it. Reload it to see the latest text.",
            ),
          );
          return;
        }
        setError(
          response.status === 403
            ? t(
                "dataroom.imageReview.noPermission",
                "You don't have permission to edit this document.",
              )
            : response.status === 409
              ? t(
                  "dataroom.imageReview.notEditable",
                  "This image has no text of its own.",
                )
              : response.status === 422
                ? t(
                    "dataroom.imageReview.invalidText",
                    "This text can't be saved. Make sure it isn't empty.",
                  )
                : t(
                    "dataroom.imageReview.saveFailed",
                    "Couldn't save. Try again.",
                  ),
        );
        return;
      }
      const updated = (await response.json()) as DocumentImage;
      setItems((all) =>
        all.map((item) => (item.id === updated.id ? updated : item)),
      );
      onUpdated(updated);
      setBaseVersion(updated.content_version);
      if (dirty) {
        toast.success(
          t(
            "dataroom.imageReview.saved",
            "Saved. Search updates after re-indexing.",
          ),
        );
      }
      if (index === total - 1 && total > 1) {
        toast.success(t("dataroom.imageReview.allDone", "All images reviewed"));
      }
      advance();
    } catch {
      setError(
        t("dataroom.imageReview.saveFailed", "Couldn't save. Try again."),
      );
    } finally {
      setSaving(false);
    }
  }, [
    editable,
    current.needs_review,
    saving,
    baseVersion,
    confirmDiscard,
    blank,
    documentId,
    current.id,
    dirty,
    draft,
    onUpdated,
    t,
    index,
    total,
    advance,
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (confirmDiscard) setConfirmDiscard(false);
        else requestClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]):not([tabindex="-1"]), textarea, [href]',
          ),
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (first && last) {
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        void submit();
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight")
        e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, [confirmDiscard, requestClose, submit]);

  const kindLabel = useMemo(
    () =>
      t(`dataroom.imageReview.kind.${current.kind}`, {
        defaultValue:
          current.kind.charAt(0).toUpperCase() + current.kind.slice(1),
      }),
    [t, current.kind],
  );
  const pageLabel = t("dataroom.imageReview.page", {
    page: current.page,
    defaultValue: "Page {{page}}",
  });
  const navBlocked = dirty || saving;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-hidden
        tabIndex={-1}
        onClick={requestClose}
        className={`absolute inset-0 cursor-default bg-[rgba(11,15,26,0.32)] backdrop-blur-[2px] transition-opacity duration-[220ms] ease-out motion-reduce:transition-none ${mounted ? "opacity-100" : "opacity-0"}`}
      />
      <div
        ref={dialogRef}
        className={`relative z-10 flex h-[min(88vh,900px)] w-[min(1200px,96vw)] flex-col overflow-hidden rounded-[16px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-[0_24px_48px_rgba(0,0,0,0.18)] transition-all duration-[220ms] ease-out motion-reduce:transition-none ${mounted ? "scale-100 opacity-100" : "scale-[0.97] opacity-0"}`}
      >
        <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-5">
          <div
            className="mt-px flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
            aria-hidden
          >
            <Lucide.ScanText className="size-[18px]" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-paragraph font-semibold text-[var(--text-primary)]"
            >
              {t("dataroom.imageReview.title", "Review image text")}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-small text-[var(--text-secondary)]">
              <span>
                {pageLabel} · {kindLabel}
              </span>
              <SourceBadge image={current} />
              {current.ocr_confidence != null ? (
                <span>
                  {t("dataroom.imageReview.confidence", {
                    value: Math.round(current.ocr_confidence * 100),
                    defaultValue: "Scan confidence {{value}}%",
                  })}
                </span>
              ) : null}
            </div>
          </div>
          <Button
            variant="secondary"
            size="icon"
            aria-label={t("dataroom.imageReview.close", "Close")}
            onClick={requestClose}
            className="-mr-1.5 -mt-1 size-7 shrink-0 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <Lucide.X className="size-4" strokeWidth={2} aria-hidden />
          </Button>
        </div>

        <div className="grid min-h-0 flex-1 grid-rows-[minmax(240px,40vh)_auto] gap-4 overflow-y-auto px-5 pb-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:grid-rows-1 lg:overflow-hidden">
          <ImagePane
            markers={markers}
            active={activeMarker}
            src={documentImageSrc(documentId, current.id)}
            alt={t("dataroom.citationImageAlt", {
              kind: kindLabel,
              page: current.page,
              defaultValue: "{{kind}} on page {{page}}",
            })}
          />

          <div className="flex flex-col gap-3 lg:min-h-0">
            {current.needs_review && checks.length > 0 ? (
              <Callout
                tone="warning"
                className="shrink-0"
                title={t("dataroom.imageReview.checkThese", "Check these")}
              >
                {/* -ml-2 puts each chip's number under the title; the row keeps its padding for the hover fill. */}
                <ul className="-ml-2 max-h-[180px] overflow-auto">
                  {checks.map(({ item, number }) => (
                    <ReviewItemChip
                      key={`${item.kind}-${item.text}-${number}`}
                      item={item}
                      number={number}
                      active={number === activeMarker}
                      onHover={(hovering) =>
                        setHoveredMarker(hovering ? number : null)
                      }
                      onSelect={() => {
                        setSelectedMarker(number);
                        if (textareaRef.current)
                          selectInTextarea(textareaRef.current, item.text);
                      }}
                    />
                  ))}
                </ul>
              </Callout>
            ) : null}

            <FieldLabel tone="muted" htmlFor={`${titleId}-text`} className="shrink-0">
              {t("dataroom.imageReview.textLabel", "Extracted text")}
            </FieldLabel>
            <textarea
              id={`${titleId}-text`}
              ref={textareaRef}
              value={draft}
              readOnly={!editable}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
              className="min-h-[240px] flex-1 resize-none rounded-md border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-3 py-2 font-[family-name:var(--font-mono)] text-small leading-[1.6] text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] read-only:bg-[var(--bg-secondary)]"
            />

            {current.ocr_text && current.text_source !== "ocr" ? (
              <div className="shrink-0">
                <button
                  type="button"
                  onClick={() => setShowOcr((v) => !v)}
                  aria-expanded={showOcr}
                  className="flex items-center gap-1 text-small font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Lucide.ChevronRight
                    className={`size-3.5 transition-transform duration-fast ${showOcr ? "rotate-90" : ""}`}
                    strokeWidth={2}
                    aria-hidden
                  />
                  {t(
                    "dataroom.imageReview.compareOcr",
                    "Compare with the scan",
                  )}
                </button>
                {showOcr ? (
                  <pre className="mt-2 max-h-[160px] overflow-auto whitespace-pre-wrap rounded-md bg-[var(--bg-secondary)] px-3 py-2 font-[family-name:var(--font-mono)] text-small leading-[1.6] text-[var(--text-secondary)]">
                    {current.ocr_text}
                  </pre>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div
          className={cn(
            "flex shrink-0 flex-wrap items-center gap-3 border-t border-solid border-[var(--border-subtle)] px-5 py-3",
            !confirmDiscard && "grid grid-cols-[1fr_auto_1fr]",
          )}
        >
          {confirmDiscard ? (
            <>
              <p className="min-w-0 flex-1 text-body text-[var(--text-primary)]">
                {t(
                  "dataroom.imageReview.discardConfirm",
                  "Discard your changes to this image?",
                )}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfirmDiscard(false)}
              >
                {t("dataroom.imageReview.keepEditing", "Keep editing")}
              </Button>
              <Button variant="destructive" size="sm" onClick={onClose}>
                {t("dataroom.imageReview.discard", "Discard changes")}
              </Button>
            </>
          ) : (
            <>
              {error ? (
                <Callout
                  variant="inline"
                  tone="danger"
                  className="min-w-0"
                  action={
                    stale ? (
                      <Button variant="outline" size="sm" onClick={() => void reload()}>
                        {t("dataroom.documentText.reload", "Reload")}
                      </Button>
                    ) : null
                  }
                >
                  {error}
                </Callout>
              ) : (
                <p className="min-w-0 text-small text-[var(--text-secondary)]">
                  {!canEdit
                    ? t(
                        "dataroom.imageReview.readOnly",
                        "You can view this text but not edit it.",
                      )
                    : !current.editable
                      ? t(
                          "dataroom.imageReview.notEditable",
                          "This image has no text of its own.",
                        )
                      : null}
                </p>
              )}
              <div className="flex items-center gap-1">
                <Tooltip
                  label={
                    navBlocked
                      ? t(
                          "dataroom.imageReview.saveBlocked",
                          "Save or discard your changes first",
                        )
                      : undefined
                  }
                >
                  <Button
                    variant="secondary"
                    size="icon"
                    className="size-8"
                    aria-label={t(
                      "dataroom.imageReview.previous",
                      "Previous image",
                    )}
                    disabled={index === 0 || navBlocked}
                    onClick={() => setIndex(index - 1)}
                  >
                    <Lucide.ChevronLeft
                      className="size-4"
                      strokeWidth={2}
                      aria-hidden
                    />
                  </Button>
                </Tooltip>
                <span className="min-w-[64px] text-center text-small tabular-nums text-[var(--text-secondary)]">
                  {t("dataroom.imageReview.counter", {
                    current: index + 1,
                    total,
                    defaultValue: "{{current}} of {{total}}",
                  })}
                </span>
                <Tooltip
                  label={
                    navBlocked
                      ? t(
                          "dataroom.imageReview.saveBlocked",
                          "Save or discard your changes first",
                        )
                      : undefined
                  }
                >
                  <Button
                    variant="secondary"
                    size="icon"
                    className="size-8"
                    aria-label={t("dataroom.imageReview.next", "Next image")}
                    disabled={index === total - 1 || navBlocked}
                    onClick={() => setIndex(index + 1)}
                  >
                    <Lucide.ChevronRight
                      className="size-4"
                      strokeWidth={2}
                      aria-hidden
                    />
                  </Button>
                </Tooltip>
              </div>
              <div className="flex items-center justify-end gap-3">
                {editable && dirty ? (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setDraft(current.text)}
                      disabled={saving}
                    >
                      {t("dataroom.imageReview.discard", "Discard changes")}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void submit()}
                      isLoading={saving}
                      disabled={blank}
                    >
                      {t("dataroom.imageReview.save", "Save correction")}
                    </Button>
                  </>
                ) : editable && current.needs_review ? (
                  <Button
                    size="sm"
                    onClick={() => void submit()}
                    isLoading={saving}
                  >
                    {t("dataroom.imageReview.looksCorrect", "Looks correct")}
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
