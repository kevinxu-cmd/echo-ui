import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  attachIngestJobs,
  clearIngest,
  clearIngestSettled,
  entryStatus,
  fileIngestStatus,
  formatIngestEstimate,
  getIngestSnapshot,
  startIngest,
  summarizeIngest,
  type IngestEntry,
  type IngestJobState,
} from "./dataroom-jobs";

const entry = (
  upload: IngestJobState,
  chunking: IngestJobState,
  embedding: IngestJobState,
): IngestEntry => ({
  fileId: "fil-test",
  fileName: "test.pdf",
  source: "upload",
  stages: { upload, chunking, embedding },
});

describe("entryStatus", () => {
  it.each([
    [["STARTED", "PENDING", "PENDING"], "in_progress"],
    [["SUCCESS", "STARTED", "PENDING"], "in_progress"],
    [["SUCCESS", "SUCCESS", "SUCCESS"], "succeeded"],
    [["SUCCESS", "FAILURE", "PENDING"], "failed"],
  ] as const)("%j → %s", ([u, c, e], expected) => {
    expect(entryStatus(entry(u, c, e))).toBe(expected);
  });
});

describe("summarizeIngest", () => {
  it("counts settled files and reaches full progress when everything settles", () => {
    const summary = summarizeIngest([
      entry("SUCCESS", "SUCCESS", "SUCCESS"),
      entry("SUCCESS", "FAILURE", "PENDING"),
    ]);
    expect(summary.totalFiles).toBe(2);
    expect(summary.doneFiles).toBe(1);
    expect(summary.failedFiles).toBe(1);
    expect(summary.progress).toBe(1);
    expect(summary.allSettled).toBe(true);
    expect(summary.remainingMs).toBe(0);
  });

  it("estimates remaining work while jobs run", () => {
    const summary = summarizeIngest([entry("SUCCESS", "STARTED", "PENDING")]);
    expect(summary.allSettled).toBe(false);
    expect(summary.progress).toBeGreaterThan(0);
    expect(summary.progress).toBeLessThan(1);
    expect(summary.remainingMs).toBeGreaterThan(0);
  });

  it("expects an AI page read to take far longer than a plain parse", () => {
    const parse = summarizeIngest([entry("STARTED", "PENDING", "PENDING")]);
    const aiRead = summarizeIngest([{ ...entry("STARTED", "PENDING", "PENDING"), aiReadPage: 3 }]);
    expect(aiRead.remainingMs).toBeGreaterThanOrEqual(parse.remainingMs + 20_000);
  });

  it("scales the estimate with file size", () => {
    const small = summarizeIngest([{ ...entry("PENDING", "PENDING", "PENDING"), sizeBytes: 700_000 }]);
    const large = summarizeIngest([{ ...entry("PENDING", "PENDING", "PENDING"), sizeBytes: 23_000_000 }]);
    expect(small.remainingMs).toBeGreaterThan(20_000);
    expect(small.remainingMs).toBeLessThan(60_000);
    expect(large.remainingMs).toBeGreaterThan(5 * 60_000);
    expect(large.remainingMs).toBeLessThan(8 * 60_000);
  });

  it("is empty-safe", () => {
    const summary = summarizeIngest([]);
    expect(summary.progress).toBe(0);
    expect(summary.allSettled).toBe(false);
  });
});

describe("formatIngestEstimate", () => {
  it("formats seconds and minutes", () => {
    expect(formatIngestEstimate(2400)).toBe("~3s left");
    expect(formatIngestEstimate(95_000)).toBe("~2m left");
  });
});

describe("applyIngestJobIds via attachIngestJobs", () => {
  // Attaching jobs opens the job-events stream. jsdom has no server to answer
  // it, so the stream stays open until the client closes it, as an idle one
  // would, instead of failing and logging an error.
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
        }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("marks completed stages when resuming mid-pipeline", () => {
    clearIngest();
    startIngest({ fileId: "doc-1", fileName: "a.pdf", source: "upload", documentId: "doc-1" });
    attachIngestJobs("doc-1", {
      documentId: "doc-1",
      chunkingJobId: "chunk-job",
      embeddingJobId: "embed-job",
      uploadComplete: true,
      chunkingComplete: false,
      embeddingComplete: false,
    });
    const entry = summarizeIngest(getIngestSnapshot().entries);
    expect(entry.totalFiles).toBe(1);
    const snap = getIngestSnapshot().entries[0];
    expect(snap.stages.upload).toBe("SUCCESS");
    expect(snap.stages.chunking).toBe("PENDING");
    expect(snap.stages.embedding).toBe("PENDING");
    expect(snap.jobIds?.upload).toBeUndefined();
    clearIngest();
  });

  it("skips chunking when already complete", () => {
    clearIngest();
    startIngest({ fileId: "doc-2", fileName: "b.txt", source: "upload", documentId: "doc-2" });
    attachIngestJobs("doc-2", {
      documentId: "doc-2",
      chunkingJobId: "chunk-done",
      embeddingJobId: "embed-job",
      uploadComplete: true,
      chunkingComplete: true,
      embeddingComplete: false,
    });
    const snap = getIngestSnapshot().entries[0];
    expect(snap.stages.chunking).toBe("SUCCESS");
    expect(snap.jobIds?.chunking).toBeUndefined();
    expect(snap.jobIds?.embedding).toBe("embed-job");
    clearIngest();
  });
});

describe("fileIngestStatus", () => {
  it("treats settled document ids as succeeded after toast entries are cleared", () => {
    startIngest({ fileId: "upload-1", fileName: "a.pdf", source: "upload" });
    attachIngestJobs("upload-1", { documentId: "doc-abc" });
    clearIngest();
    expect(fileIngestStatus({ entries: [] }, "doc-abc")).toBe("succeeded");
    clearIngestSettled("doc-abc");
    expect(fileIngestStatus({ entries: [] }, "doc-abc")).toBeNull();
  });
});
