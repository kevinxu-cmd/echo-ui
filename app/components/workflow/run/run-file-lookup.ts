import type { RunStepDetail } from "~/lib/workflows.mappers";
import type { FileEntry } from "./run-file-preview-panel";

export type RunFileRef = { fileId: string; filename: string };

// shortcut: only types the preview can render; anything else gets the download fallback.
const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  txt: "text/plain",
  csv: "text/csv",
};

function walk(value: unknown, fileId: string): RunFileRef | null {
  if (value == null || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.file_id === fileId && typeof record.filename === "string") {
    return { fileId, filename: record.filename };
  }
  for (const child of Object.values(record)) {
    const found = walk(child, fileId);
    if (found) return found;
  }
  return null;
}

/** Resolves a run file id to its name from structured step data; prose that merely mentions the id never matches. */
export function findRunFile(steps: readonly RunStepDetail[], fileId: string): RunFileRef | null {
  for (let i = steps.length - 1; i >= 0; i--) {
    for (const raw of [steps[i].outputData, steps[i].inputData]) {
      if (!raw) continue;
      try {
        const found = walk(JSON.parse(raw), fileId);
        if (found) return found;
      } catch {
        // Non-JSON output (plain agent text) holds no file record.
      }
    }
  }
  return null;
}

/** Empty base64 content keeps the overlay from treating a remote file as inline text; it streams by fileId. */
export function runFilePreviewEntry(file: RunFileRef): FileEntry {
  const ext = file.filename.split(".").pop()?.toLowerCase() ?? "";
  return {
    filename: file.filename,
    contentType: CONTENT_TYPES[ext] ?? "application/octet-stream",
    content: "",
    encoding: "base64",
    fileId: file.fileId,
  };
}
