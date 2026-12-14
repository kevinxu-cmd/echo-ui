/**
 * The sidebar nav's order, as data a reader can rearrange.
 *
 * `NAV_GROUPS` in `app-sidebar` stays the source of truth for *what exists* -
 * which destinations ship, which group each one is born into, what the groups
 * are called and which icon a row draws. This module owns only *where things
 * sit*: a layout is group keys and row labels in the order the reader put them,
 * nothing else. Keeping it that thin is what lets a saved layout survive a
 * release that renames an icon, retitles a group or reroutes a destination -
 * none of that is written down here, so none of it can go stale here.
 *
 * The functions are pure so the ordering rules can be tested without a DOM;
 * `~/lib/nav-order-store` is the part that talks to `localStorage`, and
 * `~/lib/use-nav-reorder` is the part that talks to a pointer.
 */

export type NavLayoutGroup = {
  /** Stable identity for a run of rows. Never the visible label - see `key` in `app-sidebar`. */
  readonly key: string;
  /** Row labels, in reader order. May be empty: a group can be emptied and refilled. */
  readonly items: readonly string[];
};

export type NavLayout = readonly NavLayoutGroup[];

/** Where a row sits: which group, and which slot inside it. */
export type NavRowAddress = { groupKey: string; index: number };

export const NAV_ORDER_STORAGE_KEY = "echo_nav_order";

/**
 * Bumped only when a stored layout can no longer be read by
 * `reconcileNavLayout` - a shape change, not a content change. Adding,
 * removing, renaming or regrouping destinations needs no bump, because
 * reconciliation already treats the shipped defaults as the authority on what
 * exists and the stored layout as the authority only on order.
 */
export const NAV_ORDER_VERSION = 1;

type StoredNavOrder = {
  v: number;
  groups: { key: string; items: string[] }[];
};

/** A layout is only worth storing while it disagrees with what the app ships. */
export function sameNavLayout(a: NavLayout, b: NavLayout): boolean {
  if (a.length !== b.length) return false;
  return a.every((group, i) => {
    const other = b[i];
    return (
      group.key === other.key &&
      group.items.length === other.items.length &&
      group.items.every((label, j) => label === other.items[j])
    );
  });
}

/**
 * Move the group at `fromIndex` so it sits before whatever is currently at
 * `toIndex`. `toIndex === layout.length` means "past the end".
 *
 * `toIndex` is an insertion point read off the *unmodified* list, which is what
 * a drop target naturally is, so it is corrected for the removal here rather
 * than at every call site.
 */
export function moveNavGroup(layout: NavLayout, fromIndex: number, toIndex: number): NavLayout {
  if (fromIndex < 0 || fromIndex >= layout.length) return layout;
  if (toIndex === fromIndex || toIndex === fromIndex + 1) return layout;
  const next = layout.slice();
  const [moved] = next.splice(fromIndex, 1);
  const at = Math.max(0, Math.min(next.length, toIndex > fromIndex ? toIndex - 1 : toIndex));
  next.splice(at, 0, moved);
  return next;
}

/**
 * Move one row to `to`, within its own group or into another one.
 *
 * As with `moveNavGroup`, `to.index` is read off the unmodified list. A move
 * that lands a row back where it started returns the layout unchanged, so a
 * drag that goes nowhere never writes a "customised" layout to storage.
 */
export function moveNavRow(layout: NavLayout, from: NavRowAddress, to: NavRowAddress): NavLayout {
  const fromGroup = layout.findIndex((group) => group.key === from.groupKey);
  const toGroup = layout.findIndex((group) => group.key === to.groupKey);
  if (fromGroup < 0 || toGroup < 0) return layout;

  const label = layout[fromGroup].items[from.index];
  if (label === undefined) return layout;
  if (fromGroup === toGroup && (to.index === from.index || to.index === from.index + 1)) return layout;

  const groups = layout.map((group) => ({ key: group.key, items: group.items.slice() }));
  groups[fromGroup].items.splice(from.index, 1);
  let at = to.index;
  if (toGroup === fromGroup && to.index > from.index) at -= 1;
  at = Math.max(0, Math.min(groups[toGroup].items.length, at));
  groups[toGroup].items.splice(at, 0, label);
  return groups;
}

/** Which group holds `label`, and where in it. `null` when the layout has lost it. */
export function findNavRow(layout: NavLayout, label: string): NavRowAddress | null {
  for (const group of layout) {
    const index = group.items.indexOf(label);
    if (index >= 0) return { groupKey: group.key, index };
  }
  return null;
}

/**
 * Rebuild a renderable layout from what the app ships and what the reader saved.
 *
 * The stored layout is trusted for order and for nothing else, so a release can
 * add, drop or regroup destinations without a stale layout hiding them:
 *
 * - a stored group or row the app no longer ships is dropped;
 * - a row the app ships but the layout never saw is inserted into its default
 *   group at its default slot, so a new destination appears where the design
 *   put it rather than silently at the bottom;
 * - a group the app ships but the layout never saw is inserted after the
 *   nearest preceding group the reader has already placed, so a new group lands
 *   in its designed neighbourhood instead of at the top;
 * - a duplicated row (only reachable through hand-edited storage) keeps its
 *   first appearance.
 *
 * Emptying a group is a legal thing for a reader to do, so an empty group is
 * preserved rather than pruned - the nav simply stops drawing its header until
 * something is dropped back into it.
 */
export function reconcileNavLayout(defaults: NavLayout, saved: NavLayout | null): NavLayout {
  if (!saved) return defaults;

  const shippedGroups = new Set(defaults.map((group) => group.key));
  const shippedLabels = new Set(defaults.flatMap((group) => group.items));

  const placedLabels = new Set<string>();
  const groups: { key: string; items: string[] }[] = [];
  for (const group of saved) {
    if (!shippedGroups.has(group.key)) continue;
    if (groups.some((placed) => placed.key === group.key)) continue;
    const items: string[] = [];
    for (const label of group.items) {
      if (!shippedLabels.has(label) || placedLabels.has(label)) continue;
      placedLabels.add(label);
      items.push(label);
    }
    groups.push({ key: group.key, items });
  }

  defaults.forEach((group, defaultIndex) => {
    let target = groups.findIndex((placed) => placed.key === group.key);
    if (target < 0) {
      target = insertionIndexForGroup(groups, defaults, defaultIndex);
      groups.splice(target, 0, { key: group.key, items: [] });
    }
    group.items.forEach((label, defaultSlot) => {
      if (placedLabels.has(label)) return;
      placedLabels.add(label);
      const at = Math.min(defaultSlot, groups[target].items.length);
      groups[target].items.splice(at, 0, label);
    });
  });

  return groups;
}

/** Just after the last already-placed group that precedes this one by default. */
function insertionIndexForGroup(
  groups: { key: string }[],
  defaults: NavLayout,
  defaultIndex: number,
): number {
  for (let i = defaultIndex - 1; i >= 0; i -= 1) {
    const at = groups.findIndex((placed) => placed.key === defaults[i].key);
    if (at >= 0) return at + 1;
  }
  return 0;
}

export function serializeNavLayout(layout: NavLayout): string {
  const stored: StoredNavOrder = {
    v: NAV_ORDER_VERSION,
    groups: layout.map((group) => ({ key: group.key, items: group.items.slice() })),
  };
  return JSON.stringify(stored);
}

/**
 * Read a stored layout back, defensively: this is browser storage, so the value
 * can be anything at all. Anything that is not a well-formed current-version
 * layout reads as "no saved order", which reconciles to the shipped defaults.
 */
export function parseNavLayout(raw: string | null | undefined): NavLayout | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const stored = parsed as Partial<StoredNavOrder>;
  if (stored.v !== NAV_ORDER_VERSION || !Array.isArray(stored.groups)) return null;

  const groups: NavLayoutGroup[] = [];
  for (const group of stored.groups) {
    if (typeof group !== "object" || group === null) return null;
    if (typeof group.key !== "string" || !Array.isArray(group.items)) return null;
    if (!group.items.every((label): label is string => typeof label === "string")) return null;
    groups.push({ key: group.key, items: group.items.slice() });
  }
  return groups;
}
