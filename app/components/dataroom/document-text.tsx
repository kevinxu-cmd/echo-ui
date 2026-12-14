import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  fileIngestStatus,
  getIngestSnapshot,
  getServerIngestSnapshot,
  reextractDocument,
  rereadPage,
  subscribeIngest,
  subscribeIngestSettled,
} from "~/components/dataroom/dataroom-jobs";
import { ImagePane } from "~/components/dataroom/image-review";
import { estimateAiCost } from "~/components/dataroom/ingestion-mode";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/molecules/popover";
import { Button } from "~/components/ui/atoms/button";
import { Callout } from "~/components/ui/molecules/callout";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { toast } from "~/components/ui/organisms/toaster";
import type { DocumentPageList, DocumentPageText } from "~/lib/document-images";
import { requestPriorityRefresh } from "~/lib/priority-store";

export function useDocumentPagesStatus(documentId: string | null) {
  const [status, setStatus] = useState<{ available: boolean; canEdit: boolean } | null>(
    null,
  );
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!documentId) return;
    return subscribeIngestSettled((settled) => {
      if (settled === documentId) setVersion((current) => current + 1);
    });
  }, [documentId]);

  useEffect(() => {
    setStatus(null);
    if (!documentId) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(
          `/api/document-pages/${encodeURIComponent(documentId)}`,
        );
        if (!response.ok) return;
        const body = (await response.json()) as DocumentPageList;
        if (!cancelled) setStatus({ available: body.available, canEdit: body.can_edit });
      } catch {
        return;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documentId, version]);

  return status;
}

export function DocumentTextDialog({
  documentId,
  fileName,
  onClose,
  onSaved,
}: {
  documentId: string;
  fileName: string;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const { t } = useTranslation("common");
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [mounted, setMounted] = useState(false);
  const [data, setData] = useState<DocumentPageList | "error" | null>(null);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [reading, setReading] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [improveOpen, setImproveOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [version, setVersion] = useState(0);
  const ingest = useSyncExternalStore(
    subscribeIngest,
    getIngestSnapshot,
    getServerIngestSnapshot,
  );
  const ingestStatus = fileIngestStatus(ingest, documentId);

  useEffect(
    () =>
      subscribeIngestSettled((settled) => {
        if (settled !== documentId) return;
        setReading(null);
        setVersion((current) => current + 1);
      }),
    [documentId],
  );

  useEffect(() => {
    if (reading !== null && ingestStatus === "failed") setReading(null);
  }, [reading, ingestStatus]);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const frame = requestAnimationFrame(() => setMounted(true));
    (closeRef.current ?? dialogRef.current)?.focus();
    return () => {
      cancelAnimationFrame(frame);
      opener?.focus();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(
          `/api/document-pages/${encodeURIComponent(documentId)}`,
        );
        const body = response.ok
          ? ((await response.json()) as DocumentPageList)
          : null;
        if (!cancelled) {
          setData(
            (previous) =>
              body ?? (previous && previous !== "error" ? previous : "error"),
          );
        }
      } catch {
        if (!cancelled) {
          setData((previous) =>
            previous && previous !== "error" ? previous : "error",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documentId, version]);

  const pages = data && data !== "error" && data.available ? data.pages : [];
  useEffect(() => {
    if (pages.length > 0 && index > pages.length - 1)
      setIndex(pages.length - 1);
  }, [pages.length, index]);

  const current: DocumentPageText | null =
    pages[Math.min(index, Math.max(pages.length - 1, 0))] ?? null;
  const sheetPage = current !== null && current.width === null && current.height === null;
  const canEdit =
    data !== null &&
    data !== "error" &&
    data.can_edit &&
    reading === null &&
    !starting &&
    !sheetPage;
  const total = pages.length;
  const dirty = current !== null && draft !== current.text;

  useEffect(() => {
    setDraft(current?.text ?? "");
    setError(null);
    setConfirmDiscard(false);
  }, [current]);

  const go = useCallback(
    (next: number) => {
      if (dirty || saving || next < 0 || next >= total) return;
      setIndex(next);
    },
    [dirty, saving, total],
  );

  const readWithAi = useCallback(
    async (mode: "hybrid" | "llm") => {
      if (!current || reading !== null || starting) return;
      setStarting(true);
      try {
        await rereadPage(documentId, fileName, current.page, mode);
        setReading(current.page);
        setImproveOpen(false);
      } catch (error) {
        const status = error instanceof Error ? error.message : "";
        toast.error(
          status === "409"
            ? t(
                "dataroom.documentText.busy",
                "This document is being re-read. Try again when it finishes.",
              )
            : status === "403"
              ? t(
                  "dataroom.documentText.forbidden",
                  "You don't have permission to edit this document.",
                )
              : t(
                  "dataroom.documentText.readStartFailed",
                  "Couldn't start reading this page. Try again.",
                ),
        );
      } finally {
        setStarting(false);
      }
    },
    [current, reading, starting, documentId, fileName, t],
  );

  const reextract = useCallback(async () => {
    setStarting(true);
    try {
      await reextractDocument(documentId, fileName);
      onClose();
    } catch {
      toast.error(
        t("dataroom.reextractFailed", "Couldn't start reading the file again. Try again."),
      );
    } finally {
      setStarting(false);
    }
  }, [documentId, fileName, onClose, t]);

  const requestClose = useCallback(() => {
    if (dirty) setConfirmDiscard(true);
    else onClose();
  }, [dirty, onClose]);

  const save = useCallback(async () => {
    if (!current || !dirty || saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/document-pages/${encodeURIComponent(documentId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page: current.page,
            text: draft,
            base_version:
              data && data !== "error" ? data.content_version : undefined,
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
                "dataroom.documentText.forbidden",
                "You don't have permission to edit this document.",
              )
            : response.status === 409
              ? t(
                  "dataroom.documentText.busy",
                  "This document is being re-read. Try again when it finishes.",
                )
              : t(
                  "dataroom.documentText.saveFailed",
                  "Couldn't save. Try again.",
                ),
        );
        return;
      }
      const updated = (await response.json()) as DocumentPageText;
      setData((previous) =>
        previous && previous !== "error"
          ? {
              ...previous,
              content_version: updated.content_version,
              pages: previous.pages.map((page) =>
                page.page === updated.page ? updated : page,
              ),
            }
          : previous,
      );
      requestPriorityRefresh();
      onSaved?.();
      toast.success(
        t(
          "dataroom.documentText.saved",
          "Saved. Search and answers will use the new text shortly.",
        ),
      );
    } catch {
      setError(
        t("dataroom.documentText.saveFailed", "Couldn't save. Try again."),
      );
    } finally {
      setSaving(false);
    }
  }, [current, dirty, saving, documentId, draft, data, onSaved, t]);

  const reload = useCallback(() => {
    setStale(false);
    setError(null);
    setVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (improveOpen) setImproveOpen(false);
        else if (confirmDiscard) setConfirmDiscard(false);
        else requestClose();
        return;
      }
      if (improveOpen) return;
      const typing = document.activeElement === textareaRef.current;
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !typing) {
        e.preventDefault();
        e.stopImmediatePropagation();
        go(index + (e.key === "ArrowRight" ? 1 : -1));
        return;
      }
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        void save();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]):not([tabindex="-1"]), textarea',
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
      }
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKey, { capture: true });
  }, [confirmDiscard, go, improveOpen, index, requestClose, save]);

  const aiImages =
    current?.reread_options.find((option) => option.mode === "llm")
      ?.image_count ?? 0;
  let pageAi: ReactNode = null;
  if (current && data !== null && data !== "error") {
    if (reading !== null) {
      pageAi = (
        <span className="flex items-center gap-2 text-small text-[var(--text-secondary)]">
          <Lucide.Loader2
            className="size-4 animate-spin"
            strokeWidth={2}
            aria-hidden
          />
          {t("dataroom.documentText.readingShort", {
            page: reading,
            defaultValue: "Reading page {{page}} with AI…",
          })}
        </span>
      );
    } else if (data.can_edit && aiImages > 0) {
      pageAi = (
        <Popover open={improveOpen} onOpenChange={setImproveOpen}>
          <Tooltip
            label={
              dirty
                ? t(
                    "dataroom.documentText.saveFirst",
                    "Save or discard your changes first",
                  )
                : undefined
            }
          >
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                disabled={starting || dirty}
              >
                <Lucide.Sparkles
                  className="size-3.5"
                  strokeWidth={2}
                  aria-hidden
                />
                {t("dataroom.documentText.improve", "Improve text reading")}
              </Button>
            </PopoverTrigger>
          </Tooltip>
          <PopoverContent
            align="end"
            className="z-[120] w-[min(380px,calc(100vw-32px))] p-4"
          >
            <ImprovePage
              page={current.page}
              images={aiImages}
              busy={starting}
              onConfirm={() => void readWithAi("llm")}
              onCancel={() => setImproveOpen(false)}
            />
          </PopoverContent>
        </Popover>
      );
    } else if (data.can_edit) {
      pageAi = (
        <span className="flex items-center gap-1.5 text-small text-[var(--text-muted)]">
          <Lucide.Info className="size-3.5" strokeWidth={2} aria-hidden />
          {current.passages.length === 0
            ? t(
                "dataroom.documentText.noImages",
                "No images on this page. Text comes straight from the PDF.",
              )
            : t(
                "dataroom.documentText.allRead",
                "Every image on this page was read by AI or checked.",
              )}
        </span>
      );
    }
  }

  let body: ReactNode;
  if (data === null) {
    body = (
      <div className="flex flex-1 items-center justify-center">
        <Lucide.Loader2
          className="size-6 animate-spin text-[var(--text-secondary)]"
          strokeWidth={2}
          aria-label={t("dataroom.documentText.loading", "Loading text")}
        />
      </div>
    );
  } else if (data === "error" || !data.available || total === 0) {
    body = (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <Lucide.FileQuestion
          className="size-8 text-[var(--text-muted)]"
          strokeWidth={1.75}
          aria-hidden
        />
        <p className="text-body font-medium text-[var(--text-primary)]">
          {data === "error"
            ? t(
                "dataroom.documentText.failed",
                "Couldn't load the text. Try again.",
              )
            : t(
                "dataroom.documentText.unavailable",
                "Page-by-page text isn't available for this file",
              )}
        </p>
        {data !== "error" ? (
          <p className="max-w-[420px] text-small text-[var(--text-secondary)]">
            {t(
              "dataroom.documentText.unavailableHint",
              "Read the file again to check its text page by page.",
            )}
          </p>
        ) : null}
        {data !== "error" && data.can_edit ? (
          <Button
            variant="outline"
            size="sm"
            disabled={starting}
            onClick={() => void reextract()}
          >
            {t("dataroom.reextract", "Read again")}
          </Button>
        ) : null}
      </div>
    );
  } else if (current) {
    body = (
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(240px,45vh)_auto] gap-4 overflow-y-auto px-5 pb-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-1 lg:overflow-hidden">
        <ImagePane
          src={`/api/document-page/${encodeURIComponent(documentId)}/${current.page}`}
          alt={t("dataroom.documentText.pageAlt", {
            page: current.page,
            defaultValue: "Page {{page}}",
          })}
          markers={[]}
          active={null}
        />
        <div className="flex min-h-0 flex-col gap-2">
          <textarea
            aria-label={t(
              "dataroom.documentText.textLabel",
              "Text used for search and answers",
            )}
            ref={textareaRef}
            value={draft}
            readOnly={!canEdit}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t(
              "dataroom.documentText.emptyPage",
              "No text on this page.",
            )}
            className="min-h-[200px] flex-1 resize-none rounded-[12px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] p-4 text-body leading-[1.65] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus-visible:shadow-[var(--shadow-focus)] read-only:bg-[var(--bg-secondary)]"
          />
          {sheetPage ? (
            <p className="text-small text-[var(--text-muted)]">
              {t(
                "dataroom.documentText.sheetPage",
                "This page comes from a spreadsheet. Change it with Edit table.",
              )}
            </p>
          ) : !canEdit ? (
            <p className="text-small text-[var(--text-muted)]">
              {t(
                "dataroom.documentText.readOnly",
                "You can view this text but not edit it.",
              )}
            </p>
          ) : null}
          {error ? (
            <Callout variant="inline" tone="danger">
              {error}
            </Callout>
          ) : null}
          {stale ? (
            <Button variant="outline" size="sm" onClick={reload}>
              {t("dataroom.documentText.reload", "Reload")}
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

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
        tabIndex={-1}
        className={`relative z-10 flex h-[min(90vh,960px)] w-[min(1320px,96vw)] flex-col overflow-hidden rounded-[16px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-[0_24px_48px_rgba(0,0,0,0.18)] outline-none transition-all duration-[220ms] ease-out motion-reduce:transition-none ${mounted ? "scale-100 opacity-100" : "scale-[0.97] opacity-0"}`}
      >
        <div className="flex shrink-0 items-start gap-3 px-5 pb-3 pt-5">
          <div
            className="mt-px flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
            aria-hidden
          >
            <Lucide.FileSearch className="size-[18px]" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-paragraph font-semibold text-[var(--text-primary)]"
            >
              {t("dataroom.documentText.title", "Extracted text")}
            </h2>
            <p className="mt-1 truncate text-small text-[var(--text-secondary)]">
              {current
                ? t("dataroom.documentText.subtitle", {
                    name: fileName,
                    page: current.page,
                    total,
                    defaultValue: "{{name}} · Page {{page}} of {{total}}",
                  })
                : fileName}
            </p>
          </div>
          {pageAi ? (
            <div className="hidden shrink-0 sm:flex">{pageAi}</div>
          ) : null}
          <Button
            ref={closeRef}
            variant="secondary"
            size="icon"
            aria-label={t("dataroom.documentText.close", "Close")}
            onClick={requestClose}
            className="-mr-1.5 -mt-1 size-7 shrink-0 rounded-[8px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <Lucide.X className="size-4" strokeWidth={2} aria-hidden />
          </Button>
        </div>

        {body}

        {current ? (
          <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-solid border-[var(--border-subtle)] px-5 py-3">
            <div />
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                aria-label={t(
                  "dataroom.documentText.previous",
                  "Previous page",
                )}
                disabled={index === 0 || dirty || saving}
                onClick={() => go(index - 1)}
              >
                <Lucide.ChevronLeft
                  className="size-4"
                  strokeWidth={2}
                  aria-hidden
                />
              </Button>
              <span
                className="text-small tabular-nums text-[var(--text-secondary)]"
                aria-live="polite"
              >
                {current.page} / {total}
              </span>
              <Button
                variant="outline"
                size="sm"
                aria-label={t("dataroom.documentText.next", "Next page")}
                disabled={index === total - 1 || dirty || saving}
                onClick={() => go(index + 1)}
              >
                <Lucide.ChevronRight
                  className="size-4"
                  strokeWidth={2}
                  aria-hidden
                />
              </Button>
            </div>
            {confirmDiscard ? (
              <div className="flex items-center justify-end gap-2">
                <span className="text-small text-[var(--text-secondary)]">
                  {t(
                    "dataroom.documentText.discardPrompt",
                    "Discard your changes to this page?",
                  )}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmDiscard(false)}
                >
                  {t("dataroom.documentText.keepEditing", "Keep editing")}
                </Button>
                <Button variant="destructive" size="sm" onClick={onClose}>
                  {t("dataroom.documentText.discard", "Discard changes")}
                </Button>
              </div>
            ) : dirty ? (
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => setDraft(current.text)}
                >
                  {t("dataroom.documentText.discard", "Discard changes")}
                </Button>
                <Button size="sm" disabled={saving} onClick={() => void save()}>
                  {saving
                    ? t("dataroom.documentText.saving", "Saving…")
                    : t("dataroom.documentText.save", "Save")}
                </Button>
              </div>
            ) : (
              <div />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ImprovePage({
  page,
  images,
  busy,
  onConfirm,
  onCancel,
}: {
  page: number;
  images: number;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-secondary)]">
          <Lucide.Sparkles
            className="size-4 text-[var(--text-secondary)]"
            strokeWidth={2}
            aria-hidden
          />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-body font-semibold text-[var(--text-primary)]">
            {t("dataroom.documentText.improveTitle", {
              page,
              defaultValue: "Improve page {{page}}",
            })}
          </p>
          <p className="text-small text-[var(--text-secondary)]">
            {t(
              "dataroom.documentText.improveDescription",
              "AI reads every image on this page that only the scan has read. Digital text in the PDF stays as it is, and images already read by AI or checked by someone are skipped.",
            )}
          </p>
          <p className="text-small font-medium text-[var(--text-primary)]">
            {t("dataroom.documentText.improveCount", {
              count: images,
              cost: estimateAiCost(images),
              defaultValue_one: "Re-reads {{count}} image · about {{cost}}",
              defaultValue_other: "Re-reads {{count}} images · about {{cost}}",
            })}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={busy}>
          {t("common.cancel", "Cancel")}
        </Button>
        <Button size="sm" disabled={busy} onClick={onConfirm}>
          {busy
            ? t("dataroom.documentText.starting", "Starting…")
            : t("dataroom.documentText.rereadPage", "Re-read page")}
        </Button>
      </div>
    </div>
  );
}
