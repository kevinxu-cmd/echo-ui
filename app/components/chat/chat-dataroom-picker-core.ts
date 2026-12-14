/**
 * Tree arithmetic for the composer's dataroom picker, kept out of the component
 * so the sections, counts, paths and search can be tested against plain data.
 *
 * The picker shows one folder level at a time. The root level is not the org
 * root folder's raw children: it is split into the same three sections the
 * Dataroom page uses, so a team folder never reads as a sibling of the org's
 * own shared folders, and every user's personal folder is grouped instead of
 * interleaved with them.
 */

/** The fields the picker reads. `DataroomFolder` and `DataroomFile` satisfy these. */
export type PickerFolder = {
  id: string;
  name: string;
  parentId: string | null;
  systemRole: string | null;
};

export type PickerFile = { id: string; name: string; folderIds: string[] };

export type PickerSectionKey = "organization" | "teams" | "personal";

export type PickerSection<Folder extends PickerFolder, File extends PickerFile> = {
  key: PickerSectionKey;
  folders: Folder[];
  files: File[];
};

export type PickerSearchHit<Item> = {
  item: Item;
  /** Ancestor folder names, org root excluded. Empty for a top-level item. */
  path: string[];
  /**
   * The root-level section the hit lives under - what a top-level hit, with
   * no path to show, names instead. An admin sees every user's personal
   * folder, so "dev-admin@…" can sit both under a team and under Personal.
   */
  section: PickerSectionKey;
};

export type DataroomIndex<Folder extends PickerFolder, File extends PickerFile> = {
  /** Root level, grouped. Sections with nothing in them are omitted. */
  sections: PickerSection<Folder, File>[];
  /** One folder's direct children, in source order. */
  level: (folderId: string) => { folders: Folder[]; files: File[] };
  /** Distinct files anywhere under `folderId`. */
  fileCount: (folderId: string) => number;
  /** Folder ids from just below the org root down to `folderId`, inclusive. */
  pathIds: (folderId: string) => string[];
  folderById: Map<string, Folder>;
  search: (query: string) => {
    folders: PickerSearchHit<Folder>[];
    files: PickerSearchHit<File>[];
  };
};

const TEAM_ROLE = "team_root";
const PERSONAL_ROLE = "user_personal_org";

export function buildDataroomIndex<Folder extends PickerFolder, File extends PickerFile>(
  folders: readonly Folder[],
  files: readonly File[],
  rootId: string,
): DataroomIndex<Folder, File> {
  const folderById = new Map(folders.map((folder) => [folder.id, folder]));

  const childrenOf = new Map<string, Folder[]>();
  for (const folder of folders) {
    if (folder.parentId == null) continue;
    const siblings = childrenOf.get(folder.parentId);
    if (siblings) siblings.push(folder);
    else childrenOf.set(folder.parentId, [folder]);
  }

  const filesIn = new Map<string, File[]>();
  for (const file of files) {
    for (const folderId of new Set(file.folderIds)) {
      const bucket = filesIn.get(folderId);
      if (bucket) bucket.push(file);
      else filesIn.set(folderId, [file]);
    }
  }

  /** Folder ids from `folderId` up to (not including) the org root. Cycle-safe. */
  const ancestry = (folderId: string): string[] => {
    const chain: string[] = [];
    const seen = new Set<string>();
    let cursor: string | null = folderId;
    while (cursor && cursor !== rootId && !seen.has(cursor)) {
      seen.add(cursor);
      const folder = folderById.get(cursor);
      if (!folder) break;
      chain.push(cursor);
      cursor = folder.parentId;
    }
    return chain;
  };

  // Every file credited once to each folder above it. A Set per folder, not a
  // counter, because one document can be linked into two folders that share
  // an ancestor, and the ancestor still holds it only once.
  const filesUnder = new Map<string, Set<string>>();
  for (const file of files) {
    for (const folderId of file.folderIds) {
      for (const ancestorId of ancestry(folderId)) {
        const set = filesUnder.get(ancestorId);
        if (set) set.add(file.id);
        else filesUnder.set(ancestorId, new Set([file.id]));
      }
    }
  }

  const rootChildren = childrenOf.get(rootId) ?? [];
  const sections: PickerSection<Folder, File>[] = [
    {
      key: "organization" as const,
      folders: rootChildren.filter(
        (folder) => folder.systemRole !== TEAM_ROLE && folder.systemRole !== PERSONAL_ROLE,
      ),
      files: filesIn.get(rootId) ?? [],
    },
    {
      key: "teams" as const,
      folders: rootChildren.filter((folder) => folder.systemRole === TEAM_ROLE),
      files: [],
    },
    {
      key: "personal" as const,
      folders: rootChildren.filter((folder) => folder.systemRole === PERSONAL_ROLE),
      files: [],
    },
  ].filter((section) => section.folders.length > 0 || section.files.length > 0);

  /** The section of the top-level folder `folderId` sits under (or is). */
  const sectionOf = (folderId: string): PickerSectionKey => {
    const top = ancestry(folderId).at(-1);
    const role = top ? folderById.get(top)?.systemRole : null;
    if (role === TEAM_ROLE) return "teams";
    if (role === PERSONAL_ROLE) return "personal";
    return "organization";
  };

  /** Names from just below the org root down to `folderId`, inclusive. */
  const pathNames = (folderId: string): string[] =>
    ancestry(folderId)
      .reverse()
      .map((id) => folderById.get(id)?.name ?? "");

  return {
    sections,
    level: (folderId) => ({
      folders: childrenOf.get(folderId) ?? [],
      files: filesIn.get(folderId) ?? [],
    }),
    fileCount: (folderId) => filesUnder.get(folderId)?.size ?? 0,
    pathIds: (folderId) => ancestry(folderId).reverse(),
    folderById,
    search: (query) => {
      const needle = query.trim().toLowerCase();
      if (!needle) return { folders: [], files: [] };
      return {
        folders: folders
          .filter((folder) => folder.id !== rootId && folder.parentId !== null)
          .filter((folder) => folder.name.toLowerCase().includes(needle))
          .map((folder) => ({
            item: folder,
            path: folder.parentId ? pathNames(folder.parentId) : [],
            section: sectionOf(folder.id),
          })),
        files: files
          .filter((file) => file.name.toLowerCase().includes(needle))
          .map((file) => {
            // A file linked into several folders is shown under the first,
            // which is the primary link (`folderId` on the full model).
            const home = file.folderIds[0] ?? null;
            return {
              item: file,
              path: home ? pathNames(home) : [],
              section: home ? sectionOf(home) : ("organization" as const),
            };
          }),
      };
    },
  };
}

export type ContextSummary =
  | { kind: "all"; total: number }
  | { kind: "some"; selected: number; total: number }
  | { kind: "none" };

/** The footer line: how much of the dataroom the next turn will read. */
export function summarizeContext(
  files: readonly PickerFile[],
  isFileSelected: (id: string) => boolean,
): ContextSummary {
  const total = files.length;
  let selected = 0;
  for (const file of files) if (isFileSelected(file.id)) selected += 1;
  if (selected === 0) return { kind: "none" };
  if (selected === total) return { kind: "all", total };
  return { kind: "some", selected, total };
}
