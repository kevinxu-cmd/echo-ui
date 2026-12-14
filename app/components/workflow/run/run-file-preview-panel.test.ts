import { describe, expect, it } from "vitest";
import { extractFileEntries } from "./run-file-preview-panel";

describe("extractFileEntries", () => {
  it("reads a by-reference run file", () => {
    const [entry] = extractFileEntries({
      file_id: "f-1",
      filename: "a.pdf",
      content_type: "application/pdf",
      size_bytes: 2048,
      content: "text",
      encoding: "utf-8",
    });
    expect(entry).toMatchObject({ fileId: "f-1", filename: "a.pdf", sizeBytes: 2048 });
  });
});
