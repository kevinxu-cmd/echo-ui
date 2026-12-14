/**
 * The global search overlay's open state as an observable module store.
 *
 * Same shape as `~/lib/priority-store`: a frozen snapshot plus a listener set,
 * read through `useSyncExternalStore`. It lives outside React because some of
 * the overlay's trigger surfaces - the Chat page's "See all chats" button among
 * them - are not descendants of `AppSidebar`, where the overlay is mounted, and
 * because every route renders its own `AppSidebar`, so component state there
 * would reset on navigation.
 *
 * A page that opens the overlay on a facet is scoping the search to itself; the
 * overlay shows that facet as a removable chip in the field.
 *
 * Spec 3.1: facet preselection is a value passed on open, never a URL param.
 */
import type { SearchFacet } from "~/lib/search-model";

export type SearchOverlaySnapshot = { open: boolean; facet: SearchFacet };

type Listener = () => void;

const listeners = new Set<Listener>();

const CLOSED: SearchOverlaySnapshot = Object.freeze({ open: false, facet: "all" as SearchFacet });

let snapshot: SearchOverlaySnapshot = CLOSED;

/** No-ops when the next value is field-identical, so `useSyncExternalStore`
 *  never sees a new identity for an unchanged state and no subscriber
 *  re-renders for nothing. */
function commit(next: SearchOverlaySnapshot): void {
  if (snapshot.open === next.open && snapshot.facet === next.facet) return;
  snapshot = Object.freeze(next);
  for (const listener of [...listeners]) listener();
}

export function subscribeSearchOverlay(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSearchOverlaySnapshot(): SearchOverlaySnapshot {
  return snapshot;
}

/** Always closed, so SSR and the first client render agree. */
export function getSearchOverlayServerSnapshot(): SearchOverlaySnapshot {
  return CLOSED;
}

/** Opens the overlay, optionally on a preselected facet. Spec 3.1 triggers 2, 3 and 4. */
export function openGlobalSearch(facet: SearchFacet = "all"): void {
  commit({ open: true, facet });
}

/** Spec 3.8: re-opening starts from the zero-query state, so the facet resets
 *  too. A facet that survived a close would make the next ⌘K open on a filter
 *  the user did not choose. */
export function closeGlobalSearch(): void {
  commit(CLOSED);
}

/** The ⌘K binding toggles, so ⌘K while open closes. Spec 3.7. */
export function toggleGlobalSearch(facet: SearchFacet = "all"): void {
  if (snapshot.open) closeGlobalSearch();
  else openGlobalSearch(facet);
}

/** Test-only reset. */
export function resetGlobalSearch(): void {
  snapshot = CLOSED;
  for (const listener of [...listeners]) listener();
}
