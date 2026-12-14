import { describe, expect, it } from "vitest";
import {
  buildWorkflowFileRunInput,
  setStepUploadFields,
  stepUploadBody,
  WORKFLOW_FILE_UPLOAD_MAX_BYTES,
} from "./workflow-file-run-input";

function mockFile(name: string, type: string, bytes: Uint8Array): File {
  const copy = bytes.slice();
  return {
    name,
    type,
    size: copy.byteLength,
    arrayBuffer: async () =>
      copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength),
  } as unknown as File;
}

describe("buildWorkflowFileRunInput", () => {
  it("encodes text files as utf-8", async () => {
    const file = mockFile("note.txt", "text/plain", new TextEncoder().encode("hello workflow"));
    const input = await buildWorkflowFileRunInput(file);
    expect(input).toEqual({
      filename: "note.txt",
      content_type: "text/plain",
      content: "hello workflow",
      encoding: "utf-8",
    });
  });

  it("encodes binary as base64", async () => {
    const bytes = new Uint8Array([0, 1, 2, 255]);
    const file = mockFile("blob.bin", "application/octet-stream", bytes);
    const input = await buildWorkflowFileRunInput(file);
    expect(input.encoding).toBe("base64");
    expect(input.content).toBe(btoa(String.fromCharCode(...bytes)));
  });

  it("rejects oversized files", async () => {
    const big = new Uint8Array(WORKFLOW_FILE_UPLOAD_MAX_BYTES + 1);
    const file = mockFile("huge.bin", "application/octet-stream", big);
    await expect(buildWorkflowFileRunInput(file)).rejects.toThrow(/too large/i);
  });
});

describe("step upload form fields", () => {
  it("round-trips a Data Room document and a picked file", () => {
    const fromDataroom = new FormData();
    setStepUploadFields(fromDataroom, { document_id: "doc-1" });
    expect(stepUploadBody(fromDataroom)).toEqual({ document_id: "doc-1" });

    const file = { filename: "a.txt", content_type: "text/plain", content: "hi", encoding: "utf-8" as const };
    const fromComputer = new FormData();
    setStepUploadFields(fromComputer, file);
    expect(stepUploadBody(fromComputer)).toEqual({ file });

    const saveTo = { kind: "cloud" as const, connection_id: "conn-1", folder_id: null };
    const toStorage = new FormData();
    setStepUploadFields(toStorage, { save_to: saveTo });
    expect(stepUploadBody(toStorage)).toEqual({ save_to: saveTo });
  });

  it("rejects malformed or mistyped upload fields", () => {
    const cases: Record<string, string>[] = [
      { saveTo: "{not json" },
      { saveTo: JSON.stringify({ kind: "ftp" }) },
      { saveTo: JSON.stringify({ kind: "cloud", connection_id: 7, folder_id: null }) },
      { saveTo: JSON.stringify({ kind: "dataroom", folder_id: 3 }) },
      { file: JSON.stringify({ filename: "a.txt", content_type: "text/plain", content: "hi", encoding: "rot13" }) },
    ];
    for (const fields of cases) {
      const fd = new FormData();
      for (const [key, value] of Object.entries(fields)) fd.set(key, value);
      expect(stepUploadBody(fd)).toBeNull();
    }
  });
});
