import { describe, expect, it } from "vitest";
import {
  OFF_DATAROOM_SELECTION,
  WHOLE_DATAROOM_SELECTION,
  descendantFolderIds,
  documentScope,
  excludedDocumentIds,
  fileIdsUnderFolder,
  folderSelectionState,
  hasDataroomContext,
  includedDocumentIds,
  includedItemCount,
  isFileSelected,
  isWholeDataroom,
  removeItem,
  setWhole,
  toggleFile,
  toggleFolder,
  type FileNode,
  type FolderNode,
} from "./dataroom-selection";

// root
//  ├─ a
//  │   └─ a1
//  └─ b
const folders: FolderNode[] = [
  { id: "root", parentId: null },
  { id: "a", parentId: "root" },
  { id: "a1", parentId: "a" },
  { id: "b", parentId: "root" },
];

const files: FileNode[] = [
  { id: "f-root", folderIds: ["root"] },
  { id: "f-a", folderIds: ["a"] },
  { id: "f-a1", folderIds: ["a1"] },
  { id: "f-b", folderIds: ["b"] },
  { id: "f-shared", folderIds: ["a1", "b"] },
];

const sel = (s: typeof WHOLE_DATAROOM_SELECTION, fileId: string) =>
  isFileSelected(s, folders, files, fileId);
const fstate = (s: typeof WHOLE_DATAROOM_SELECTION, id: string) =>
  folderSelectionState(s, folders, files, id);

describe("descendantFolderIds / fileIdsUnderFolder", () => {
  it("walks the tree", () => {
    expect(descendantFolderIds(folders, "a").sort()).toEqual(["a", "a1"]);
    expect(fileIdsUnderFolder(folders, files, "a").sort()).toEqual([
      "f-a",
      "f-a1",
      "f-shared",
    ]);
  });

  it("is cycle-safe", () => {
    const cyclic: FolderNode[] = [
      { id: "x", parentId: "y" },
      { id: "y", parentId: "x" },
    ];
    expect(descendantFolderIds(cyclic, "x").sort()).toEqual(["x", "y"]);
  });
});

describe("whole mode", () => {
  it("starts with everything selected and no filter", () => {
    expect(isWholeDataroom(WHOLE_DATAROOM_SELECTION)).toBe(true);
    expect(hasDataroomContext(WHOLE_DATAROOM_SELECTION)).toBe(true);
    for (const f of files) expect(sel(WHOLE_DATAROOM_SELECTION, f.id)).toBe(true);
    expect(documentScope(WHOLE_DATAROOM_SELECTION, folders, files)).toEqual({});
  });

  it("deselecting a file carves it out", () => {
    const s = toggleFile(WHOLE_DATAROOM_SELECTION, "f-a");
    expect(sel(s, "f-a")).toBe(false);
    expect(isWholeDataroom(s)).toBe(false);
    expect(fstate(s, "a")).toBe("some");
    expect(excludedDocumentIds(s, files)).toEqual(["f-a"]);
    expect(documentScope(s, folders, files)).toEqual({ excludeDocumentIds: ["f-a"] });
  });

  it("toggling a folder excludes then re-includes its files", () => {
    const off = toggleFolder(WHOLE_DATAROOM_SELECTION, folders, files, "a");
    expect(fstate(off, "a")).toBe("none");
    expect(off.excludedFileIds.sort()).toEqual(["f-a", "f-a1", "f-shared"]);
    const on = toggleFolder(off, folders, files, "a");
    expect(fstate(on, "a")).toBe("all");
  });
  it("an empty folder can be unticked and ticked again", () => {
    const withEmpty = [...folders, { id: "empty", parentId: "root" }];
    const off = toggleFolder(WHOLE_DATAROOM_SELECTION, withEmpty, files, "empty");
    expect(folderSelectionState(off, withEmpty, files, "empty")).toBe("none");
    const on = toggleFolder(off, withEmpty, files, "empty");
    expect(folderSelectionState(on, withEmpty, files, "empty")).toBe("all");
  });
});

describe("custom mode (off)", () => {
  it("starts empty: nothing selected, no RAG", () => {
    expect(isWholeDataroom(OFF_DATAROOM_SELECTION)).toBe(false);
    expect(hasDataroomContext(OFF_DATAROOM_SELECTION)).toBe(false);
    for (const f of files) expect(sel(OFF_DATAROOM_SELECTION, f.id)).toBe(false);
    expect(documentScope(OFF_DATAROOM_SELECTION, folders, files)).toEqual({});
  });

  it("including a file scopes RAG to it", () => {
    const s = toggleFile(OFF_DATAROOM_SELECTION, "f-b");
    expect(sel(s, "f-b")).toBe(true);
    expect(includedItemCount(s)).toBe(1);
    expect(hasDataroomContext(s)).toBe(true);
    expect(documentScope(s, folders, files)).toEqual({ includeDocumentIds: ["f-b"] });
  });

  it("including a folder selects its files and resolves recursively", () => {
    const s = toggleFolder(OFF_DATAROOM_SELECTION, folders, files, "a");
    expect(fstate(s, "a")).toBe("all");
    expect(sel(s, "f-a1")).toBe(true); // nested
    expect(includedDocumentIds(s, folders, files).sort()).toEqual([
      "f-a",
      "f-a1",
      "f-shared",
    ]);
  });

  it("dedupes a folder + a file within it", () => {
    let s = toggleFolder(OFF_DATAROOM_SELECTION, folders, files, "a");
    s = toggleFile(s, "f-a1");
    expect(includedDocumentIds(s, folders, files).filter((id) => id === "f-a1")).toHaveLength(
      1,
    );
  });

  it("removeItem drops a pick", () => {
    let s = toggleFolder(OFF_DATAROOM_SELECTION, folders, files, "a");
    s = toggleFile(s, "f-b");
    s = removeItem(s, "folder", "a");
    expect(s.includedFolderIds).toEqual([]);
    expect(s.includedFileIds).toEqual(["f-b"]);
  });
});

describe("setWhole", () => {
  it("flips modes and clears the other mode's state", () => {
    const custom = toggleFile(OFF_DATAROOM_SELECTION, "f-b");
    const whole = setWhole(true);
    expect(whole.whole).toBe(true);
    expect(whole.includedFileIds).toEqual([]);

    const excluded = toggleFile(WHOLE_DATAROOM_SELECTION, "f-a");
    const off = setWhole(false);
    expect(off.whole).toBe(false);
    expect(off.excludedFileIds).toEqual([]);
    // inputs untouched
    expect(custom.includedFileIds).toEqual(["f-b"]);
    expect(excluded.excludedFileIds).toEqual(["f-a"]);
  });
});
