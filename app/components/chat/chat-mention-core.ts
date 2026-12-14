/**
 * Pure logic for composer `@` mentions (design §5).
 *
 * Mentions live in the draft as literal text plus a side-car map. A mention is
 * live only while its exact literal is still in the draft, so deleting the text
 * deletes the mention with no cursor bookkeeping and no orphan cleanup. That is
 * also why labels containing spaces work: liveness is a whole-string search,
 * not a token scan.
 */
import {
  documentScope,
  OFF_DATAROOM_SELECTION,
  type FileNode,
  type FolderNode,
} from "~/lib/dataroom-selection";

export type DraftMention = {
  kind: "file" | "folder";
  id: string;
  /** The exact literal inserted after the "@". Used to test liveness. */
  label: string;
};

export type MentionItem = {
  kind: "file" | "folder";
  id: string;
  name: string;
  /** Parent folder name, shown muted beside the name. Null at the root. */
  parentName: string | null;
};

type SearchFolder = { id: string; name: string; parentId: string | null; updatedAt?: string };
type SearchFile = { id: string; name: string; folderId: string | null; updatedAt?: string };

export type MentionSearchInput = {
  query: string;
  folders: readonly SearchFolder[];
  files: readonly SearchFile[];
  limit?: number;
};

export type MentionScopeInput = {
  enableRag: boolean;
  scope: { includeDocumentIds?: string[]; excludeDocumentIds?: string[] };
  mentionIds: readonly string[];
};

export type MentionScopeResult = {
  enableRag: boolean;
  includeDocumentIds?: string[];
  excludeDocumentIds?: string[];
};

const WHITESPACE = /\s/;

/**
 * The active `@` query at the caret, or null.
 *
 * A query is active when scanning back from the caret finds an "@" that is
 * preceded by start-of-string or whitespace, with no whitespace in between.
 * The whitespace stop is what keeps an email address from opening the popover.
 */
export function mentionQueryAt(
  text: string,
  caret: number,
): { query: string; start: number } | null {
  for (let i = caret - 1; i >= 0; i -= 1) {
    const char = text[i];
    if (char === "@") {
      const before = i === 0 ? " " : text[i - 1];
      if (!WHITESPACE.test(before)) return null;
      return { query: text.slice(i + 1, caret), start: i };
    }
    if (WHITESPACE.test(char)) return null;
  }
  return null;
}

/**
 * Replace the active query span with `@{name}`, returning the new caret offset.
 * A trailing space follows so the next word starts cleanly, unless the caret
 * already sits on whitespace - completing mid-sentence must not double it up.
 *
 * Either way the caret lands PAST that separator, never on it. A caret sitting
 * immediately after the mention is still inside an active query as far as
 * `mentionQueryAt` is concerned: it scans back, finds the same "@", and hands
 * the accepted name straight back as a live query. The popover would reopen on
 * the row just chosen, and the next character typed would extend the literal
 * into "@Notes.mdx" instead of starting a word.
 */
export function applyMention(
  text: string,
  caret: number,
  name: string,
): { text: string; caret: number } {
  const hit = mentionQueryAt(text, caret);
  if (!hit) return { text, caret };
  const needsSpace = !WHITESPACE.test(text[caret] ?? "");
  const inserted = `@${name}${needsSpace ? " " : ""}`;
  return {
    text: text.slice(0, hit.start) + inserted + text.slice(caret),
    // Inserting a space already puts the caret past it; reusing the draft's own
    // whitespace has to step over that one character explicitly.
    caret: hit.start + inserted.length + (needsSpace ? 0 : 1),
  };
}

/** The mentions whose literal is still in the draft, de-duplicated by id. */
export function liveMentions(
  text: string,
  mentions: readonly DraftMention[],
): DraftMention[] {
  const seen = new Set<string>();
  const live: DraftMention[] = [];
  for (const mention of mentions) {
    if (seen.has(mention.id)) continue;
    if (!text.includes(`@${mention.label}`)) continue;
    seen.add(mention.id);
    live.push(mention);
  }
  return live;
}

/**
 * Newest first; entries with no timestamp sort last. ISO-8601 sorts correctly
 * byte-wise, so plain comparison beats `localeCompare` on a list that re-sorts
 * on every keystroke.
 */
function byRecency(a: { updatedAt?: string }, b: { updatedAt?: string }): number {
  const left = a.updatedAt ?? "";
  const right = b.updatedAt ?? "";
  if (left === right) return 0;
  return left > right ? -1 : 1;
}

/**
 * Folders first, then files. A bare "@" lists the most recently updated items
 * rather than showing nothing.
 */
export function searchMentionables({
  query,
  folders,
  files,
  limit = 8,
}: MentionSearchInput): MentionItem[] {
  const needle = query.trim().toLowerCase();
  const folderById = new Map(folders.map((folder) => [folder.id, folder]));
  const matches = (name: string) => needle === "" || name.toLowerCase().includes(needle);

  const rank = <T extends { name: string; updatedAt?: string }>(a: T, b: T) => {
    if (needle !== "") {
      const aPrefix = a.name.toLowerCase().startsWith(needle) ? 0 : 1;
      const bPrefix = b.name.toLowerCase().startsWith(needle) ? 0 : 1;
      if (aPrefix !== bPrefix) return aPrefix - bPrefix;
    }
    return byRecency(a, b);
  };

  const folderItems: MentionItem[] = folders
    .filter((folder) => matches(folder.name))
    .sort(rank)
    .map((folder) => ({
      kind: "folder",
      id: folder.id,
      name: folder.name,
      parentName: folder.parentId ? (folderById.get(folder.parentId)?.name ?? null) : null,
    }));

  const fileItems: MentionItem[] = files
    .filter((file) => matches(file.name))
    .sort(rank)
    .map((file) => ({
      kind: "file",
      id: file.id,
      name: file.name,
      parentName: file.folderId ? (folderById.get(file.folderId)?.name ?? null) : null,
    }));

  return [...folderItems, ...fileItems].slice(0, limit);
}

/**
 * Documents a mention set resolves to. Reuses the selection machinery rather
 * than reimplementing folder expansion, so a mentioned folder covers exactly
 * what selecting it in the picker would cover.
 */
export function mentionDocumentIds(
  mentions: readonly DraftMention[],
  folders: readonly FolderNode[],
  files: readonly FileNode[],
): string[] {
  return (
    documentScope(
      {
        ...OFF_DATAROOM_SELECTION,
        includedFolderIds: mentions.filter((m) => m.kind === "folder").map((m) => m.id),
        includedFileIds: mentions.filter((m) => m.kind === "file").map((m) => m.id),
      },
      folders,
      files,
    ).includeDocumentIds ?? []
  );
}

/**
 * Fold this turn's mentions into the send payload (design §5.3). Additive: the
 * standing scope is never narrowed, and nothing here writes back into state.
 */
export function applyMentionScope({
  enableRag,
  scope,
  mentionIds,
}: MentionScopeInput): MentionScopeResult {
  if (mentionIds.length === 0) return { enableRag, ...scope };

  // Off: an explicit mention is an instruction to read that file, so it turns
  // retrieval on for this turn only, scoped to what was mentioned.
  if (!enableRag) return { enableRag: true, includeDocumentIds: [...mentionIds] };

  // Relies on `documentScope` returning at most one of the two keys: a scope
  // carrying both would lose its exclusions to this branch.
  if (scope.includeDocumentIds) {
    const union = new Set([...scope.includeDocumentIds, ...mentionIds]);
    return { enableRag, includeDocumentIds: [...union] };
  }

  // Whole mode: a mention outranks a standing exclusion.
  if (scope.excludeDocumentIds) {
    const mentioned = new Set(mentionIds);
    const remaining = scope.excludeDocumentIds.filter((id) => !mentioned.has(id));
    return remaining.length > 0 ? { enableRag, excludeDocumentIds: remaining } : { enableRag };
  }

  return { enableRag };
}
