import { formatShortDate } from "~/utils/format";

export type DraftVersionRailItem = {
  id: string;
  n: number;
  title: string;
  date: string;
  author: string;
  current: boolean;
};

/** Format a default version label from a monotonic sequence number. */
export function defaultVersionTitleFromSequence(sequence: number): string {
  return `v${sequence}`;
}

/**
 * How a version is named everywhere it appears: its own title, with the
 * positional `v{n}` only as a fallback for rows that have no meaningful one
 * ("Saved" is the optimistic placeholder stamped in before the loader catches
 * up on a commit).
 *
 * Every surface that names a version MUST come through here. Titles are
 * monotonic (`v{next_version_number}` at commit time) and renameable, so
 * deletions leave gaps and `n` is NOT the version's identity - the run tab
 * strip used to label the head "v3" from its position while the rail called the
 * same version "v8".
 */
export function draftVersionRailLabel(item: Pick<DraftVersionRailItem, "n" | "title">): string {
  return item.title && item.title !== "Saved" ? item.title : `v${item.n}`;
}

type PlaceholderHead = Pick<DraftVersionRailItem, "id" | "title" | "date" | "author">;

type VersionLike = { id: string; createdAt: number; title: string };

/** Build sidebar version rows from draft versions + head id (stable ids, not display numbers). */
export function buildDraftVersionRailItems(
  versions: VersionLike[],
  headVersionId: string | null,
  authorName: string,
  timeZone: string,
  options?: {
    removedIds?: Iterable<string>;
    placeholderHead?: PlaceholderHead | null;
  },
): DraftVersionRailItem[] {
  const removed = new Set(options?.removedIds ?? []);
  const sorted = [...versions]
    .filter((v) => !removed.has(v.id))
    .sort((a, b) => b.createdAt - a.createdAt);

  const headId = headVersionId?.trim() || null;
  const placeholder = options?.placeholderHead;
  const needsPlaceholder = Boolean(placeholder && !sorted.some((v) => v.id === placeholder.id));

  const rows: DraftVersionRailItem[] = sorted.map((v, i) => ({
    id: v.id,
    n: sorted.length - i,
    title: v.title,
    date: formatShortDate(v.createdAt, timeZone),
    author: authorName,
    current: headId ? v.id === headId : i === 0,
  }));

  if (!needsPlaceholder || !placeholder) {
    return rows;
  }

  const withPlaceholder: DraftVersionRailItem[] = [
    {
      id: placeholder.id,
      n: rows.length + 1,
      title: placeholder.title,
      date: placeholder.date,
      author: placeholder.author,
      current: true,
    },
    ...rows.map((row) => ({ ...row, current: false })),
  ];

  const total = withPlaceholder.length;
  return withPlaceholder.map((row, i) => ({ ...row, n: total - i }));
}

export function isViewingHistoricalVersion(
  selectedVersionId: string | null,
  headVersionId: string | null,
): boolean {
  if (selectedVersionId == null) return false;
  const head = headVersionId?.trim() || null;
  if (!head) return true;
  return selectedVersionId !== head;
}
