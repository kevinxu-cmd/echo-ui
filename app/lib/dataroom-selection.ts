/**
 * Pure logic for the composer's Dataroom selection. No React — the
 * `useDataroomSelection` hook wraps state around these functions.
 *
 * The picker has two modes, captured by `whole`:
 *
 * - **Whole mode** (`whole: true`): the entire dataroom is the agent's context.
 *   Every row starts checked; the user *deselects* files (`excludedFileIds`) to
 *   carve some out. Resolves to `excludeDocumentIds` (empty = search everything).
 *
 * - **Custom mode** (`whole: false`): nothing is in context by default. The user
 *   *includes* specific folders/files (`includedFolderIds` / `includedFileIds`),
 *   which show as individual composer chips. Resolves to `includeDocumentIds`
 *   (union of files under included folders ∪ included files).
 *
 * Toggling the master switch flips modes and clears the other mode's state.
 */

/** Minimal folder shape needed for resolution (DataroomFolder satisfies it). */
export type FolderNode = { id: string; parentId: string | null };
/** Minimal file shape needed for resolution (DataroomFile satisfies it). */
export type FileNode = { id: string; folderIds: string[] };

export type DataroomSelection = {
  /** Whole dataroom is the baseline (true) vs. custom hand-picked items (false). */
  whole: boolean;
  /** Whole mode: files carved out of the otherwise-whole dataroom. */
  excludedFileIds: string[];
  /** Whole mode: unticked folders, so an empty folder can show as unticked. */
  excludedFolderIds?: string[];
  /** Custom mode: folders explicitly added. */
  includedFolderIds: string[];
  /** Custom mode: files explicitly added. */
  includedFileIds: string[];
};

export type DataroomSelectionKind = "folder" | "file";

/** Whole dataroom, nothing carved out. */
export const WHOLE_DATAROOM_SELECTION: DataroomSelection = {
  whole: true,
  excludedFileIds: [],
  includedFolderIds: [],
  includedFileIds: [],
};

/** Dataroom off — custom mode with nothing picked yet. */
export const OFF_DATAROOM_SELECTION: DataroomSelection = {
  whole: false,
  excludedFileIds: [],
  includedFolderIds: [],
  includedFileIds: [],
};

/** A folder's selection relative to its descendant files. */
export type FolderSelectionState = "all" | "some" | "none";

/** `folderId` plus every folder nested under it (cycle-safe). */
export function descendantFolderIds(
  folders: readonly FolderNode[],
  folderId: string,
): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (folder.parentId == null) continue;
    const siblings = childrenByParent.get(folder.parentId);
    if (siblings) siblings.push(folder.id);
    else childrenByParent.set(folder.parentId, [folder.id]);
  }

  const result: string[] = [];
  const seen = new Set<string>();
  const stack = [folderId];
  while (stack.length > 0) {
    const id = stack.pop() as string;
    if (seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    const children = childrenByParent.get(id);
    if (children) stack.push(...children);
  }
  return result;
}

/** File ids that live in `folderId` or any folder nested under it. */
export function fileIdsUnderFolder(
  folders: readonly FolderNode[],
  files: readonly FileNode[],
  folderId: string,
): string[] {
  const folderIds = new Set(descendantFolderIds(folders, folderId));
  const result: string[] = [];
  for (const file of files) {
    if (file.folderIds.some((id) => folderIds.has(id))) result.push(file.id);
  }
  return result;
}

/** All folder ids covered by the custom-mode included folders (expanded). */
function includedFolderSet(
  selection: DataroomSelection,
  folders: readonly FolderNode[],
): Set<string> {
  const set = new Set<string>();
  for (const id of selection.includedFolderIds) {
    for (const descendant of descendantFolderIds(folders, id)) set.add(descendant);
  }
  return set;
}

/** Whether a file is currently in the dataroom context. */
export function isFileSelected(
  selection: DataroomSelection,
  folders: readonly FolderNode[],
  files: readonly FileNode[],
  fileId: string,
): boolean {
  if (selection.whole) return !selection.excludedFileIds.includes(fileId);
  if (selection.includedFileIds.includes(fileId)) return true;
  const covered = includedFolderSet(selection, folders);
  const file = files.find((f) => f.id === fileId);
  return file ? file.folderIds.some((id) => covered.has(id)) : false;
}

/** Whether a folder's descendant files are all / partly / none selected. */
export function folderSelectionState(
  selection: DataroomSelection,
  folders: readonly FolderNode[],
  files: readonly FileNode[],
  folderId: string,
): FolderSelectionState {
  if (!selection.whole && selection.includedFolderIds.includes(folderId)) {
    return "all";
  }
  const ids = fileIdsUnderFolder(folders, files, folderId);
  if (ids.length === 0) {
    return selection.whole && !(selection.excludedFolderIds ?? []).includes(folderId)
      ? "all"
      : "none";
  }
  let selected = 0;
  for (const id of ids) {
    if (isFileSelected(selection, folders, files, id)) selected++;
  }
  if (selected === 0) return "none";
  if (selected === ids.length) return "all";
  return "some";
}

function withoutId(ids: string[], id: string): string[] {
  return ids.filter((x) => x !== id);
}

/** Toggle one file in/out of the dataroom (mode-aware). */
export function toggleFile(
  selection: DataroomSelection,
  fileId: string,
): DataroomSelection {
  if (selection.whole) {
    return selection.excludedFileIds.includes(fileId)
      ? { ...selection, excludedFileIds: withoutId(selection.excludedFileIds, fileId) }
      : { ...selection, excludedFileIds: [...selection.excludedFileIds, fileId] };
  }
  return selection.includedFileIds.includes(fileId)
    ? { ...selection, includedFileIds: withoutId(selection.includedFileIds, fileId) }
    : { ...selection, includedFileIds: [...selection.includedFileIds, fileId] };
}

/** Toggle a whole folder (mode-aware). */
export function toggleFolder(
  selection: DataroomSelection,
  folders: readonly FolderNode[],
  files: readonly FileNode[],
  folderId: string,
): DataroomSelection {
  if (selection.whole) {
    const ids = fileIdsUnderFolder(folders, files, folderId);
    const fullySelected =
      folderSelectionState(selection, folders, files, folderId) === "all";
    const excluded = new Set(selection.excludedFileIds);
    const excludedFolders = new Set(selection.excludedFolderIds ?? []);
    const subtree = descendantFolderIds(folders, folderId);
    if (fullySelected) {
      for (const id of ids) excluded.add(id);
      for (const id of subtree) excludedFolders.add(id);
    } else {
      for (const id of ids) excluded.delete(id);
      for (const id of subtree) excludedFolders.delete(id);
    }
    return { ...selection, excludedFileIds: [...excluded], excludedFolderIds: [...excludedFolders] };
  }
  return selection.includedFolderIds.includes(folderId)
    ? {
        ...selection,
        includedFolderIds: withoutId(selection.includedFolderIds, folderId),
      }
    : {
        ...selection,
        includedFolderIds: [...selection.includedFolderIds, folderId],
      };
}

/** Remove a custom-mode item (used by the composer chips). */
export function removeItem(
  selection: DataroomSelection,
  kind: DataroomSelectionKind,
  id: string,
): DataroomSelection {
  if (kind === "folder") {
    return {
      ...selection,
      includedFolderIds: withoutId(selection.includedFolderIds, id),
    };
  }
  return { ...selection, includedFileIds: withoutId(selection.includedFileIds, id) };
}

/** Switch the master mode, clearing the other mode's state. */
export function setWhole(whole: boolean): DataroomSelection {
  return whole ? { ...WHOLE_DATAROOM_SELECTION } : { ...OFF_DATAROOM_SELECTION };
}

/** Whole dataroom with nothing carved out — the master checkbox reads "all". */
export function isWholeDataroom(selection: DataroomSelection): boolean {
  return selection.whole && selection.excludedFileIds.length === 0;
}

/** Number of custom-mode picks (folders + files). */
export function includedItemCount(selection: DataroomSelection): number {
  return selection.includedFolderIds.length + selection.includedFileIds.length;
}

/** True when RAG should run: whole mode, or custom mode with at least one pick. */
export function hasDataroomContext(selection: DataroomSelection): boolean {
  return selection.whole || includedItemCount(selection) > 0;
}

/**
 * Custom-mode document ids to include, ordered by the `files` array. Union of
 * files under included folders (recursive) ∪ directly-included files, deduped.
 */
export function includedDocumentIds(
  selection: DataroomSelection,
  folders: readonly FolderNode[],
  files: readonly FileNode[],
): string[] {
  const covered = includedFolderSet(selection, folders);
  const direct = new Set(selection.includedFileIds);
  const result: string[] = [];
  for (const file of files) {
    if (direct.has(file.id) || file.folderIds.some((id) => covered.has(id))) {
      result.push(file.id);
    }
  }
  return result;
}

/** Whole-mode file ids to omit, ordered by the `files` array and filtered to live ids. */
export function excludedDocumentIds(
  selection: DataroomSelection,
  files: readonly FileNode[],
): string[] {
  const excluded = new Set(selection.excludedFileIds);
  return files.filter((file) => excluded.has(file.id)).map((file) => file.id);
}

/**
 * The document scope to send to the backend. Whole mode → `excludeDocumentIds`
 * (omitted when nothing is carved out, i.e. search everything). Custom mode →
 * `includeDocumentIds` (omitted when nothing resolves).
 */
export function documentScope(
  selection: DataroomSelection,
  folders: readonly FolderNode[],
  files: readonly FileNode[],
): { includeDocumentIds?: string[]; excludeDocumentIds?: string[] } {
  if (selection.whole) {
    const exclude = excludedDocumentIds(selection, files);
    return exclude.length > 0 ? { excludeDocumentIds: exclude } : {};
  }
  const include = includedDocumentIds(selection, folders, files);
  return include.length > 0 ? { includeDocumentIds: include } : {};
}
