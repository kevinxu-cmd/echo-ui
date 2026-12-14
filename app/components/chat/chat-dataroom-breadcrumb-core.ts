/**
 * Pure derivation for the composer tab's dataroom breadcrumb (design §4).
 *
 * Kept free of React and of i18n: the suffix is returned structurally so the
 * component owns every user-visible string, and every rule is unit-testable
 * with plain vitest.
 */

/** Structural subset of `DataroomFolder` the breadcrumb reads. */
export type BreadcrumbFolder = { id: string; name: string; parentId: string | null };

/** Structural subset of `DataroomFile` the breadcrumb reads. */
export type BreadcrumbFile = { id: string; name: string; folderId: string | null };

export type BreadcrumbState = "whole" | "scoped" | "off" | "empty";

export type BreadcrumbSuffix =
  | { kind: "allFiles" }
  | { kind: "allFilesHidden"; hidden: number }
  | { kind: "fileCount"; count: number };

export type DataroomBreadcrumb = {
  state: BreadcrumbState;
  /** Path segments after the pinned "Dataroom" root. May be empty. */
  segments: string[];
  suffix: BreadcrumbSuffix | null;
};

export type BreadcrumbInput = {
  folders: readonly BreadcrumbFolder[];
  files: readonly BreadcrumbFile[];
  /** Org root folder id. Never appears as a segment; the pinned word stands for it. */
  rootId: string;
  hasContext: boolean;
  whole: boolean;
  excludedCount: number;
  /** Documents in scope, not items picked. See design §4. */
  documentCount: number;
  includedFolderIds: readonly string[];
  includedFileIds: readonly string[];
};

/**
 * Folder ids from the org root down to `folderId`, inclusive, root excluded.
 * A missing parent or a parentId cycle stops the walk rather than hanging.
 */
function idChain(
  folderId: string | null,
  folderById: Map<string, BreadcrumbFolder>,
  rootId: string,
): string[] {
  const chain: string[] = [];
  const seen = new Set<string>();
  let cursor = folderId;
  while (cursor && cursor !== rootId && !seen.has(cursor)) {
    seen.add(cursor);
    const folder = folderById.get(cursor);
    if (!folder) break;
    chain.unshift(cursor);
    cursor = folder.parentId;
  }
  return chain;
}

/** The longest id chain shared by every input chain. Empty when they diverge at the root. */
function commonPrefix(chains: string[][]): string[] {
  if (chains.length === 0) return [];
  const [first, ...rest] = chains;
  let length = first.length;
  for (const chain of rest) {
    let i = 0;
    while (i < length && i < chain.length && chain[i] === first[i]) i += 1;
    length = i;
  }
  return first.slice(0, length);
}

export function deriveDataroomBreadcrumb(input: BreadcrumbInput): DataroomBreadcrumb {
  const {
    folders,
    files,
    rootId,
    hasContext,
    whole,
    excludedCount,
    documentCount,
    includedFolderIds,
    includedFileIds,
  } = input;

  // Fresh literals rather than shared singletons: the caller owns `segments`.
  if (files.length === 0) return { state: "empty", segments: [], suffix: null };
  if (!hasContext) return { state: "off", segments: [], suffix: null };

  if (whole) {
    return {
      state: "whole",
      segments: [],
      suffix:
        excludedCount > 0
          ? { kind: "allFilesHidden", hidden: excludedCount }
          : { kind: "allFiles" },
    };
  }

  const folderById = new Map(folders.map((folder) => [folder.id, folder]));
  const fileById = new Map(files.map((file) => [file.id, file]));
  const name = (id: string) => folderById.get(id)?.name ?? id;

  // Rule 5: one file, no folders - name the document itself.
  if (includedFileIds.length === 1 && includedFolderIds.length === 0) {
    const file = fileById.get(includedFileIds[0]);
    if (file) {
      return {
        state: "scoped",
        segments: [...idChain(file.folderId, folderById, rootId).map(name), file.name],
        suffix: null,
      };
    }
  }

  // Rules 6 and 7: anchor each picked item on a folder, then share a prefix.
  const chains: string[][] = [];
  for (const folderId of includedFolderIds) {
    if (folderById.has(folderId)) chains.push(idChain(folderId, folderById, rootId));
  }
  for (const fileId of includedFileIds) {
    const file = fileById.get(fileId);
    if (file) chains.push(idChain(file.folderId, folderById, rootId));
  }

  return {
    state: "scoped",
    segments: commonPrefix(chains).map(name),
    suffix: { kind: "fileCount", count: documentCount },
  };
}

/**
 * Keep the path to one line: above `max` segments, the middle collapses to a
 * single ellipsis so the first and last stay readable. Always a new array, so
 * the caller never has to wonder whether it may mutate the result.
 */
export function collapseSegments(segments: string[], max = 3): string[] {
  if (segments.length <= max) return [...segments];
  return [segments[0], "…", segments[segments.length - 1]];
}
