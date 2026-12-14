import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Download, Eye, FileText, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { toast } from "~/components/ui/organisms/toaster";
import { PdfPageViewer } from "~/components/dataroom/pdf-page-viewer";
import { runFilePdfUrls } from "~/utils/pdf-page-viewer";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type FileEntry = {
  filename: string;
  contentType: string;
  content: string;
  encoding: "utf-8" | "base64";
  fileId?: string;
  sizeBytes?: number;
};

function isFileRecord(v: unknown): v is Record<string, unknown> {
  return v != null && typeof v === "object" && "filename" in v && "content" in v && typeof (v as Record<string, unknown>).filename === "string";
}

function toFileEntry(v: Record<string, unknown>): FileEntry {
  return {
    filename: v.filename as string,
    contentType: (v.content_type as string) ?? "application/octet-stream",
    content: (v.content as string) ?? "",
    encoding: (v.encoding as "utf-8" | "base64") ?? "utf-8",
    fileId: typeof v.file_id === "string" ? v.file_id : undefined,
    sizeBytes: typeof v.size_bytes === "number" ? v.size_bytes : undefined,
  };
}

export function extractFileEntries(input: Record<string, unknown> | null): FileEntry[] {
  if (!input) return [];
  if (isFileRecord(input)) return [toFileEntry(input)];
  const entries: FileEntry[] = [];
  for (const value of Object.values(input)) {
    if (isFileRecord(value)) {
      entries.push(toFileEntry(value as Record<string, unknown>));
    }
  }
  return entries;
}

export function runFileUrl(fileId: string): string {
  return `/api/workflow-run-file/${encodeURIComponent(fileId)}`;
}

function estimateSize(entry: FileEntry): string {
  const bytes = entry.sizeBytes ?? (entry.encoding === "base64"
    ? Math.ceil((entry.content.length * 3) / 4)
    : new TextEncoder().encode(entry.content).length);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Lookup entries stream by fileId with empty content, so an estimate would read "0 B"; null hides the size. */
export function previewSizeLabel(entry: FileEntry): string | null {
  return entry.fileId && entry.sizeBytes === undefined && !entry.content ? null : estimateSize(entry);
}

function base64ToBlob(base64: string, contentType: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: contentType });
}

function entryToBlob(entry: FileEntry): Blob {
  return entry.encoding === "base64"
    ? base64ToBlob(entry.content, entry.contentType)
    : new Blob([entry.content], { type: entry.contentType || "text/plain" });
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function downloadRunFile(fileId: string, filename: string): Promise<boolean> {
  try {
    const response = await fetch(runFileUrl(fileId));
    if (!response.ok) return false;
    saveBlob(await response.blob(), filename);
    return true;
  } catch {
    return false;
  }
}

async function downloadFile(entry: FileEntry): Promise<boolean> {
  if (entry.fileId) return downloadRunFile(entry.fileId, entry.filename);
  saveBlob(entryToBlob(entry), entry.filename);
  return true;
}

function isPdf(ct: string) {
  return ct === "application/pdf";
}
function isImage(ct: string) {
  return ct.startsWith("image/");
}
function isText(entry: FileEntry) {
  return entry.encoding === "utf-8" || entry.contentType.startsWith("text/");
}

export function FilePreviewOverlay({
  file,
  onClose,
  inDialog = false,
}: {
  file: FileEntry;
  onClose: () => void;
  /** Render as a Radix dialog: it traps and restores focus, and inside a parent modal it stays clickable and Escape closes only it. */
  inDialog?: boolean;
}) {
  const { t } = useTranslation("common");
  const titleId = useId();
  // Read during render: by the time an effect runs, Radix has already moved focus into the preview.
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));

  const blobUrl = useMemo(
    () => (file.fileId ? runFileUrl(file.fileId) : URL.createObjectURL(entryToBlob(file))),
    [file],
  );
  const pdfUrls = useMemo(
    () => (file.fileId && isPdf(file.contentType) ? runFilePdfUrls(file.fileId) : null),
    [file],
  );

  useEffect(() => {
    if (file.fileId) return;
    return () => URL.revokeObjectURL(blobUrl);
  }, [blobUrl, file.fileId]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    // Radix dialogs handle Escape themselves, and only for the topmost layer.
    if (inDialog) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, inDialog]);

  const handleDownload = useCallback(() => {
    void downloadFile(file).then((ok) => {
      if (!ok) toast.error(t("workflow.run.downloadFailed", "Download failed. Try again."));
    });
  }, [file, t]);

  let content: React.ReactNode;
  if (pdfUrls) {
    content = <PdfPageViewer urls={pdfUrls} title={file.filename} />;
  } else if (isImage(file.contentType)) {
    content = (
      <div className="flex size-full items-center justify-center p-8">
        <img
          src={blobUrl}
          alt={file.filename}
          className="max-h-full max-w-full object-contain"
        />
      </div>
    );
  } else if (isText(file)) {
    content = (
      <div className="flex size-full justify-center overflow-auto p-8">
        <pre className="max-w-[min(96vw,900px)] whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--text-primary)]">
          {file.content}
        </pre>
      </div>
    );
  } else {
    content = (
      <div className="flex size-full flex-col items-center justify-center gap-4 p-8">
        <FileText className="size-12 text-[var(--text-disabled)]" strokeWidth={1.5} aria-hidden />
        <p className="text-body text-[var(--text-muted)]">{t("workflow.previewNotAvailable", "Preview not available for this file type.")}</p>
        <button
          type="button"
          onClick={handleDownload}
          className="rounded-[8px] bg-[var(--bg-tertiary)] px-4 py-2 text-body font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-secondary)]"
        >
          {t("workflow.downloadFile", "Download file")}
        </button>
      </div>
    );
  }

  const shellClass = "fixed inset-0 z-[100] flex flex-col gap-1 p-2 focus-visible:outline-none";
  const shellStyle = { background: "rgba(30, 41, 59, 0.8)" };

  const body = (
    <>
      <div className="flex w-full shrink-0 items-center justify-between gap-3 rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-tertiary)] px-4 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded bg-[var(--bg-secondary)]">
            <FileText className="size-5 text-[var(--text-primary)]" strokeWidth={2} aria-hidden />
          </div>
          {inDialog ? (
            <Dialog.Title className="min-w-0 truncate text-body font-medium text-[var(--text-primary)]">
              {file.filename}
            </Dialog.Title>
          ) : (
            <p
              id={titleId}
              className="min-w-0 truncate text-body font-medium text-[var(--text-primary)]"
            >
              {file.filename}
            </p>
          )}
          {previewSizeLabel(file) ? (
            <span className="shrink-0 text-small text-[var(--text-muted)]">
              {previewSizeLabel(file)}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={handleDownload}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            aria-label={t("workflow.download", "Download")}
          >
            <Download className="size-5" strokeWidth={2} aria-hidden />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            aria-label={t("workflow.closePreview", "Close preview")}
          >
            <X className="size-5" strokeWidth={2} aria-hidden />
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        {content}
      </div>
    </>
  );

  if (inDialog) {
    return (
      <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
        <Dialog.Portal>
          <Dialog.Content
            className={shellClass}
            style={shellStyle}
            aria-describedby={undefined}
            // With no Dialog.Trigger, Radix would drop focus on the body; hand it back to what opened the preview.
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              if (opener instanceof HTMLElement) opener.focus();
            }}
          >
            {body}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return createPortal(
    <div className={shellClass} style={shellStyle} role="dialog" aria-modal="true" aria-labelledby={titleId}>
      {body}
    </div>,
    document.body,
  );
}

export function RunFilePreviewButton({
  input,
}: {
  input: Record<string, unknown> | null;
}) {
  const { t } = useTranslation("common");
  const [previewFile, setPreviewFile] = useState<FileEntry | null>(null);
  const files = extractFileEntries(input);
  if (files.length === 0) return null;

  return (
    <>
      <Tooltip label={t("workflow.previewUploadedFile", "Preview uploaded file")}>
        <button
          type="button"
          onClick={() => setPreviewFile(files[0])}
          aria-label={t("workflow.previewUploadedFile", "Preview uploaded file")}
          className="flex size-6 items-center justify-center rounded-[6px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <Eye className="size-3.5" strokeWidth={2} aria-hidden />
        </button>
      </Tooltip>
      {previewFile ? (
        <FilePreviewOverlay file={previewFile} onClose={() => setPreviewFile(null)} />
      ) : null}
    </>
  );
}

export function RunFilePreviewSection({
  input,
}: {
  input: Record<string, unknown> | null;
}) {
  const [previewFile, setPreviewFile] = useState<FileEntry | null>(null);
  const files = extractFileEntries(input);

  if (files.length === 0) return null;

  return (
    <>
      <div className="flex flex-col gap-1.5">
        {files.map((file, i) => (
          <button
            key={`${file.filename}-${i}`}
            type="button"
            onClick={() => setPreviewFile(file)}
            className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <Eye className="size-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
            <span className="min-w-0 truncate text-[12px] font-medium text-[var(--text-primary)]">
              {file.filename}
            </span>
            <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
              {estimateSize(file)}
            </span>
          </button>
        ))}
      </div>
      {previewFile ? (
        <FilePreviewOverlay file={previewFile} onClose={() => setPreviewFile(null)} />
      ) : null}
    </>
  );
}
