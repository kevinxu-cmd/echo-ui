/**
 * The reader's saved nav order as an observable module store.
 *
 * Same shape as `~/lib/priority-store`: a frozen snapshot plus a listener set,
 * read through `useSyncExternalStore`. It lives outside React because each
 * route renders its own `AppSidebar`, so component state would reset the
 * arrangement on every page change, and because two tabs of the same app should
 * not disagree about it.
 *
 * The snapshot is the *saved* layout, not the rendered one: `null` means "this
 * reader has never rearranged the nav". Reconciling that against the shipped
 * defaults is `reconcileNavLayout`'s job, done at the point of render, so this
 * store never has to know which destinations exist.
 *
 * `getNavOrderServerSnapshot` returns `null` because the server cannot read a
 * browser's storage. The nav therefore renders in its shipped order during
 * hydration and settles into the saved one immediately after - the same
 * one-frame settle every client-only preference in this app makes, and the
 * reason the arrangement is deliberately not part of the SSR payload.
 */
import {
  NAV_ORDER_STORAGE_KEY,
  parseNavLayout,
  serializeNavLayout,
  type NavLayout,
} from "~/lib/nav-order";

type Listener = () => void;

const listeners = new Set<Listener>();

let snapshot: NavLayout | null = null;
let hydrated = false;

/**
 * Storage is read once, lazily, rather than at module scope: this module is
 * imported by the server bundle too, and the first read has to happen after
 * hydration has already used the server snapshot.
 */
function hydrateOnce(): void {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    snapshot = freeze(parseNavLayout(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY)));
  } catch {
    // Private-mode storage throws on read; the shipped order is a fine answer.
    snapshot = null;
  }
}

function freeze(layout: NavLayout | null): NavLayout | null {
  if (!layout) return null;
  return Object.freeze(layout.map((group) => Object.freeze({ ...group, items: Object.freeze(group.items.slice()) })));
}

function commit(next: NavLayout | null): void {
  snapshot = next;
  for (const listener of [...listeners]) listener();
}

export function subscribeNavOrder(listener: Listener): () => void {
  hydrateOnce();
  listeners.add(listener);
  // A rearrangement in one tab is the same reader rearranging their own nav, so
  // every other open tab follows it rather than waiting for a reload.
  if (listeners.size === 1 && typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function onStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== NAV_ORDER_STORAGE_KEY) return;
  try {
    commit(freeze(parseNavLayout(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY))));
  } catch {
    commit(null);
  }
}

export function getNavOrderSnapshot(): NavLayout | null {
  hydrateOnce();
  return snapshot;
}

export function getNavOrderServerSnapshot(): NavLayout | null {
  return null;
}

/** Persist a rearrangement. Pass `null` to go back to the order the app ships. */
export function setNavOrder(layout: NavLayout | null): void {
  hydrateOnce();
  const next = freeze(layout);
  commit(next);
  if (typeof window === "undefined") return;
  try {
    if (next) window.localStorage.setItem(NAV_ORDER_STORAGE_KEY, serializeNavLayout(next));
    else window.localStorage.removeItem(NAV_ORDER_STORAGE_KEY);
  } catch {
    // Storage full or blocked: the arrangement still holds for this session.
  }
}

export function resetNavOrder(): void {
  setNavOrder(null);
}

/** Test seam: drop both the cached snapshot and the storage entry. */
export function clearNavOrderForTests(): void {
  hydrated = false;
  snapshot = null;
  try {
    window.localStorage.removeItem(NAV_ORDER_STORAGE_KEY);
  } catch {
    // no storage in this environment
  }
}
