import { useCallback, useMemo, useState } from "react";
import type {
  DataroomFile,
  DataroomFolder,
} from "~/components/dataroom/dataroom-data";
import {
  documentScope,
  excludedDocumentIds,
  folderSelectionState,
  hasDataroomContext,
  includedItemCount,
  isFileSelected as isFileSelectedFn,
  isWholeDataroom,
  removeItem,
  setWhole as setWholeSelection,
  toggleFile,
  toggleFolder,
  type DataroomSelection,
  type DataroomSelectionKind,
  type FolderSelectionState,
  WHOLE_DATAROOM_SELECTION,
  OFF_DATAROOM_SELECTION,
} from "~/lib/dataroom-selection";

export type AttachedItem = {
  kind: DataroomSelectionKind;
  id: string;
  name: string;
};

/**
 * Build the initial selection from an optional persisted scope (existing chat)
 * or from the whole-mode preference (new chat).
 */
function buildInitialSelection(
  initialWhole: boolean,
  persistedIncludeIds?: string[] | null,
  persistedExcludeIds?: string[] | null,
): DataroomSelection {
  if (persistedIncludeIds?.length) {
    return {
      ...OFF_DATAROOM_SELECTION,
      includedFileIds: [...persistedIncludeIds],
    };
  }
  if (persistedExcludeIds?.length) {
    return {
      ...WHOLE_DATAROOM_SELECTION,
      excludedFileIds: [...persistedExcludeIds],
    };
  }
  return setWholeSelection(initialWhole);
}

/**
 * Composer Dataroom selection. Whole mode treats the entire dataroom as context
 * (deselect to carve out); custom mode (off) lets the user hand-pick items shown
 * as chips. The master switch flips modes. Seeds from `initialWhole` (the saved
 * Knowledge Base preference) or from a persisted chat scope.
 */
export function useDataroomSelection(
  folders: DataroomFolder[],
  files: DataroomFile[],
  initialWhole: boolean,
  persistedIncludeIds?: string[] | null,
  persistedExcludeIds?: string[] | null,
) {
  const [selection, setSelection] = useState<DataroomSelection>(() =>
    buildInitialSelection(initialWhole, persistedIncludeIds, persistedExcludeIds),
  );

  const onToggleFile = useCallback(
    (id: string) => setSelection((s) => toggleFile(s, id)),
    [],
  );
  const onToggleFolder = useCallback(
    (id: string) => setSelection((s) => toggleFolder(s, folders, files, id)),
    [folders, files],
  );
  const remove = useCallback(
    (kind: DataroomSelectionKind, id: string) =>
      setSelection((s) => removeItem(s, kind, id)),
    [],
  );
  const setWhole = useCallback(
    (whole: boolean) => setSelection(setWholeSelection(whole)),
    [],
  );

  const isFileSelected = useCallback(
    (id: string) => isFileSelectedFn(selection, folders, files, id),
    [selection, folders, files],
  );
  const folderState = useCallback(
    (id: string): FolderSelectionState =>
      folderSelectionState(selection, folders, files, id),
    [selection, folders, files],
  );

  const folderById = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );
  const fileById = useMemo(() => new Map(files.map((f) => [f.id, f])), [files]);

  /** Custom-mode chips: included folders then files, in pick order. */
  const attachedItems = useMemo<AttachedItem[]>(() => {
    if (selection.whole) return [];
    const items: AttachedItem[] = [];
    for (const id of selection.includedFolderIds) {
      const folder = folderById.get(id);
      if (folder) items.push({ kind: "folder", id, name: folder.name });
    }
    for (const id of selection.includedFileIds) {
      const file = fileById.get(id);
      if (file) items.push({ kind: "file", id, name: file.name });
    }
    return items;
  }, [selection, folderById, fileById]);

  const scope = useMemo(
    () => documentScope(selection, folders, files),
    [selection, folders, files],
  );
  const excludedCount = useMemo(
    () => (selection.whole ? excludedDocumentIds(selection, files).length : 0),
    [selection, files],
  );

  return {
    selection,
    setSelection,
    whole: selection.whole,
    isWhole: isWholeDataroom(selection),
    onToggleFile,
    onToggleFolder,
    remove,
    setWhole,
    isFileSelected,
    folderState,
    attachedItems,
    excludedCount,
    itemCount: includedItemCount(selection),
    hasContext: hasDataroomContext(selection),
    scope,
  };
}
