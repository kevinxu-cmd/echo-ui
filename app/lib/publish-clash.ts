/**
 * Same-name handling for publishing agents and workflows - pure, DOM-free.
 *
 * Publishing never changes something already published: every publish makes a
 * new, separate item, so nothing a team or another workflow relies on moves
 * under them. What that leaves is two ways to end up with look-alike cards,
 * and the publish dialog treats them differently:
 *
 *   - "republish": this draft was published before. Publishing again is a new
 *     version that sits beside the old ones, each with its own card and
 *     version label; nothing folds or replaces anything.
 *   - "name": an unrelated item already has this name. Two different things
 *     with one name are easy to mix up, so the dialog offers a rename.
 *
 * Lineage comes from `sourceDraftId`, which the API returns on every published
 * agent and workflow.
 */

/** The fields of a published agent or workflow that clash detection reads. */
export type PublishedRef = {
  id: string;
  name: string;
  /** The draft it was published from; null for imports and drafts since deleted. */
  sourceDraftId: string | null;
  ownedByUser: boolean;
  /** Who to name when the clash is someone else's; null when unknown. */
  publishedByName: string | null;
  /** The draft version it was published from; null when the API does not say. */
  sourceVersionId: string | null;
  /** Epoch ms of the publish, for "published on" and for picking the newest. */
  publishedAt: number | null;
};

export type PublishClash =
  /** `latest` is the newest earlier publish of this draft; `count` how many there are. */
  | { kind: "republish"; latest: PublishedRef; count: number }
  /** `other` is the newest unrelated item that already carries this name. */
  | { kind: "name"; other: PublishedRef };

/** Names compare the way people read them: case, spacing and width ignored. */
export function normalizeName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function newestFirst(a: PublishedRef, b: PublishedRef): number {
  return (b.publishedAt ?? 0) - (a.publishedAt ?? 0);
}

/**
 * What publishing `candidate` would collide with, or null when nothing does.
 * Earlier publishes of the same draft win over a name match: that is the far
 * more common case (editing and publishing again), and its advice differs.
 */
export function findPublishClash(
  candidate: { name: string; draftId: string | null },
  published: readonly PublishedRef[],
): PublishClash | null {
  if (candidate.draftId) {
    const lineage = published.filter((item) => item.sourceDraftId === candidate.draftId).sort(newestFirst);
    if (lineage.length > 0) return { kind: "republish", latest: lineage[0], count: lineage.length };
  }
  const name = normalizeName(candidate.name);
  if (!name) return null;
  const sameName = published.filter((item) => normalizeName(item.name) === name).sort(newestFirst);
  return sameName.length > 0 ? { kind: "name", other: sameName[0] } : null;
}
