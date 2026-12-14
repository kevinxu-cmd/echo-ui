import { describe, expect, it } from "vitest";

import type { RunStepDetail } from "~/lib/workflows.mappers";
import { previewSizeLabel } from "./run-file-preview-panel";
import { findRunFile, runFilePreviewEntry } from "./run-file-lookup";

const ID = "5a08e67a-d1f1-4d67-8eba-7be4211ef7f3";

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-1",
    nodeId: "node-1",
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: 1,
    completedAt: 2,
    durationMs: 1,
    ...overrides,
  };
}

const download = step({
  nodeType: "file_download",
  outputData: JSON.stringify({
    file_id: ID,
    filename: "裝船通知 公版 (edited)-edited.pdf",
    saved_to: { kind: "dataroom", folder_id: "f", document_id: "d" },
  }),
});
const prose = step({ outputData: `saved PDF (file id \`${ID}\`)` });

describe("findRunFile", () => {
  it("finds the file record by id", () => {
    expect(findRunFile([prose, download], ID)).toEqual({
      fileId: ID,
      filename: "裝船通知 公版 (edited)-edited.pdf",
    });
  });

  it("finds a record nested in an object or array", () => {
    const nested = step({ outputData: JSON.stringify({ files: [{ file_id: ID, filename: "a.pdf" }] }) });
    expect(findRunFile([nested], ID)).toEqual({ fileId: ID, filename: "a.pdf" });
  });

  it("falls back to inputData", () => {
    const input = step({ inputData: JSON.stringify({ file_id: ID, filename: "in.pdf" }) });
    expect(findRunFile([input], ID)?.filename).toBe("in.pdf");
  });

  it("prefers the newest step", () => {
    const older = step({ outputData: JSON.stringify({ file_id: ID, filename: "old.pdf" }) });
    const newer = step({ outputData: JSON.stringify({ file_id: ID, filename: "new.pdf" }) });
    expect(findRunFile([older, newer], ID)?.filename).toBe("new.pdf");
  });

  it("ignores prose that only mentions the id", () => {
    expect(findRunFile([prose], ID)).toBeNull();
  });

  it("returns null for an id no step produced", () => {
    expect(findRunFile([download], "00000000-0000-4000-8000-000000000000")).toBeNull();
  });
});

describe("runFilePreviewEntry", () => {
  it("maps a PDF to application/pdf", () => {
    expect(runFilePreviewEntry({ fileId: "x", filename: "a.PDF" })).toMatchObject({
      contentType: "application/pdf",
      fileId: "x",
      content: "",
      encoding: "base64",
    });
  });

  it("falls back to octet-stream for an unknown extension", () => {
    expect(runFilePreviewEntry({ fileId: "x", filename: "a.zzz" }).contentType).toBe("application/octet-stream");
  });
});

describe("previewSizeLabel", () => {
  it("hides the size for a lookup entry", () => {
    expect(previewSizeLabel(runFilePreviewEntry({ fileId: "x", filename: "a.pdf" }))).toBeNull();
  });

  it("keeps the estimate for a fileId entry with inline content", () => {
    const entry = { ...runFilePreviewEntry({ fileId: "x", filename: "a.txt" }), content: "aGVsbG8=" };
    expect(previewSizeLabel(entry)).toBe("6 B");
  });
});
