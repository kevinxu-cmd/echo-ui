import { describe, expect, it } from "vitest";

import {
  collapseSegments,
  deriveDataroomBreadcrumb,
  type BreadcrumbInput,
} from "./chat-dataroom-breadcrumb-core";

const ROOT = "root";

const folders = [
  { id: "finance", name: "Finance", parentId: ROOT },
  { id: "q3", name: "Q3", parentId: "finance" },
  { id: "q4", name: "Q4", parentId: "finance" },
  { id: "deep", name: "Deep", parentId: "q3" },
  { id: "legal", name: "Legal", parentId: ROOT },
];

const files = [
  { id: "f1", name: "Q3-Report.pdf", folderId: "q3" },
  { id: "f2", name: "Q3-Notes.md", folderId: "q3" },
  { id: "f3", name: "Q4-Plan.pdf", folderId: "q4" },
  { id: "f4", name: "NDA.pdf", folderId: "legal" },
  { id: "f5", name: "loose.txt", folderId: null },
  { id: "f6", name: "Deep-Memo.pdf", folderId: "deep" },
];

function input(over: Partial<BreadcrumbInput> = {}): BreadcrumbInput {
  return {
    folders,
    files,
    rootId: ROOT,
    hasContext: true,
    whole: false,
    excludedCount: 0,
    documentCount: 0,
    includedFolderIds: [],
    includedFileIds: [],
    ...over,
  };
}

const count = (n: number) => ({ kind: "fileCount" as const, count: n });

describe("deriveDataroomBreadcrumb", () => {
  it.each<[string, Partial<BreadcrumbInput>, ReturnType<typeof deriveDataroomBreadcrumb>]>([
    ["empty dataroom", { files: [] }, { state: "empty", segments: [], suffix: null }],
    ["empty outranks off", { files: [], hasContext: false }, { state: "empty", segments: [], suffix: null }],
    ["no context", { hasContext: false }, { state: "off", segments: [], suffix: null }],
    ["whole", { whole: true }, { state: "whole", segments: [], suffix: { kind: "allFiles" } }],
    ["whole with exclusions", { whole: true, excludedCount: 2 }, { state: "whole", segments: [], suffix: { kind: "allFilesHidden", hidden: 2 } }],
    ["single file", { includedFileIds: ["f1"], documentCount: 1 }, { state: "scoped", segments: ["Finance", "Q3", "Q3-Report.pdf"], suffix: null }],
    ["single unfiled file", { includedFileIds: ["f5"], documentCount: 1 }, { state: "scoped", segments: ["loose.txt"], suffix: null }],
    ["two files in one folder", { includedFileIds: ["f1", "f2"], documentCount: 2 }, { state: "scoped", segments: ["Finance", "Q3"], suffix: count(2) }],
    ["single folder", { includedFolderIds: ["q3"], documentCount: 2 }, { state: "scoped", segments: ["Finance", "Q3"], suffix: count(2) }],
    ["siblings share a parent", { includedFileIds: ["f1", "f3"], documentCount: 2 }, { state: "scoped", segments: ["Finance"], suffix: count(2) }],
    ["nested and shallow share a folder", { includedFileIds: ["f6", "f1"], documentCount: 2 }, { state: "scoped", segments: ["Finance", "Q3"], suffix: count(2) }],
    ["no shared ancestor", { includedFileIds: ["f1", "f4"], documentCount: 2 }, { state: "scoped", segments: [], suffix: count(2) }],
    ["counts documents, not items", { includedFolderIds: ["q3"], includedFileIds: ["f5"], documentCount: 3 }, { state: "scoped", segments: [], suffix: count(3) }],
  ])("%s", (_name, over, expected) => {
    expect(deriveDataroomBreadcrumb(input(over))).toEqual(expected);
  });

  it.each([
    ["missing parent", [{ id: "orphan", name: "Orphan", parentId: "gone" }], ["Orphan", "z.pdf"]],
    [
      "parent cycle",
      [
        { id: "orphan", name: "A", parentId: "b" },
        { id: "b", name: "B", parentId: "orphan" },
      ],
      undefined,
    ],
  ])("survives a %s", (_name, brokenFolders, segments) => {
    const result = deriveDataroomBreadcrumb(
      input({
        folders: brokenFolders,
        files: [{ id: "z", name: "z.pdf", folderId: "orphan" }],
        includedFileIds: ["z"],
        documentCount: 1,
      }),
    );
    if (segments) expect(result.segments).toEqual(segments);
    expect(result.segments.at(-1)).toBe("z.pdf");
  });
});

describe("collapseSegments", () => {
  it.each<[string[], number | undefined, string[]]>([
    [["A", "B", "C"], undefined, ["A", "B", "C"]],
    [["A", "B", "C", "D", "E"], undefined, ["A", "…", "E"]],
    [["A", "B", "C", "D"], 5, ["A", "B", "C", "D"]],
  ])("collapses %j (max %s) to %j", (segments, max, expected) => {
    expect(collapseSegments(segments, max)).toEqual(expected);
  });
});
