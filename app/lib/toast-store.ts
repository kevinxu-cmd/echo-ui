/**
 * Toast state, as an observable module store rather than React context.
 *
 * `toast()` is a plain function, so it can be called from anywhere: an event
 * handler, a `.then()`, a module-level driver subscribing to another store, or
 * a component that has no relationship to the viewport. That is the whole
 * reason this exists - the hook-based predecessor could only be called from
 * inside the component that owned its state, which is why four routes each
 * hand-rolled their own copy instead.
 *
 * `<Toaster />` (`~/components/ui/organisms/toaster`) subscribes through
 * `useSyncExternalStore` and is the only reader.
 */

import type { ReactNode } from "react";

export type ToastTone = "default" | "success" | "error" | "warning" | "loading";

export type ToastAction = {
  label: string;
  onClick: () => void;
  /** Quiet actions render as text; the default renders as a solid button. */
  variant?: "primary" | "quiet";
  /** By default a click dismisses the toast; set to keep it open. */
  keepOpen?: boolean;
};

export type ToastRecord = {
  id: string;
  tone: ToastTone;
  title: ReactNode;
  description: ReactNode | null;
  /** Milliseconds until auto-dismiss. `null` never auto-dismisses. */
  duration: number | null;
  actions: ToastAction[];
  /** Replaces the default icon/title/description chrome entirely. */
  content: ReactNode | null;
  dismissible: boolean;
  onDismiss: (() => void) | null;
  /**
   * Marks a toast as on its way out. It stays in the snapshot so the viewport
   * can play an exit transition, and is spliced out by `removeToast` once that
   * transition ends.
   */
  dismissed: boolean;
  /**
   * Bumped on every update-in-place. The viewport restarts its dismiss timer
   * when this changes, so a toast that changes what it says gives the reader
   * the full duration again.
   */
  version: number;
};

export type ToastOptions = {
  /**
   * Reusing a live id updates that toast in place instead of enqueueing a new
   * one, keeping its position in the stack. This is what lets a single toast
   * follow a workflow run from `loading` through to its result.
   */
  id?: string;
  description?: ReactNode;
  /** `null` is sticky. Omitted means {@link DEFAULT_TOAST_DURATION}. */
  duration?: number | null;
  actions?: ToastAction[];
  dismissible?: boolean;
  onDismiss?: () => void;
};

export const DEFAULT_TOAST_DURATION = 4000;

/**
 * Hard cap on retained toasts. Only the front few are ever visible, so this is
 * a leak guard for bursts, not a display limit - the oldest are dropped first.
 */
export const MAX_TOASTS = 12;

type Listener = () => void;

const listeners = new Set<Listener>();

const EMPTY: readonly ToastRecord[] = Object.freeze([]);

let snapshot: readonly ToastRecord[] = EMPTY;
let seq = 0;

function commit(next: ToastRecord[]): void {
  snapshot = Object.freeze(next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next);
  for (const listener of [...listeners]) listener();
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Oldest first; the last entry is the front of the stack. */
export function getToastsSnapshot(): readonly ToastRecord[] {
  return snapshot;
}

/** Toasts are client-only, so the server always renders an empty viewport. */
export function getToastsServerSnapshot(): readonly ToastRecord[] {
  return EMPTY;
}

function build(
  id: string,
  tone: ToastTone,
  title: ReactNode,
  content: ReactNode | null,
  options: ToastOptions,
  version: number,
): ToastRecord {
  return {
    id,
    tone,
    title,
    description: options.description ?? null,
    duration: options.duration === undefined ? DEFAULT_TOAST_DURATION : options.duration,
    actions: options.actions ?? [],
    content,
    dismissible: options.dismissible ?? true,
    onDismiss: options.onDismiss ?? null,
    dismissed: false,
    version,
  };
}

function upsert(
  tone: ToastTone,
  title: ReactNode,
  content: ReactNode | null,
  options: ToastOptions,
): string {
  const requested = options.id;
  if (requested != null) {
    const at = snapshot.findIndex((t) => t.id === requested);
    if (at !== -1) {
      // A dismissed record is still animating out (removeToast drops it when
      // the exit transition ends). Swallow updates addressed to it: appending
      // a second record under the same id put two toasts with one React key
      // in the viewport (duplicated/flashing toasts), and resurrecting the
      // record would undo the dismissal the user just made.
      if (snapshot[at].dismissed) return requested;
      const next = [...snapshot];
      next[at] = build(requested, tone, title, content, options, snapshot[at].version + 1);
      commit(next);
      return requested;
    }
  }
  seq += 1;
  const id = requested ?? `toast-${seq}`;
  commit([...snapshot, build(id, tone, title, content, options, 0)]);
  return id;
}

/**
 * Flags a toast as leaving and fires its `onDismiss`. The record survives until
 * {@link removeToast} so the viewport can transition it out; call with no id to
 * clear everything.
 */
export function dismissToast(id?: string): void {
  let changed = false;
  const next = snapshot.map((t) => {
    if (t.dismissed || (id != null && t.id !== id)) return t;
    changed = true;
    t.onDismiss?.();
    return { ...t, dismissed: true };
  });
  if (changed) commit(next);
}

/** Drops a dismissed toast for good, once its exit transition has finished. */
export function removeToast(id: string): void {
  const next = snapshot.filter((t) => t.id !== id);
  if (next.length !== snapshot.length) commit(next);
}

/** Test-only reset; no production caller should need to clear synchronously. */
export function resetToasts(): void {
  seq = 0;
  commit([]);
}

type ToastFn = {
  (title: ReactNode, options?: ToastOptions): string;
  default: (title: ReactNode, options?: ToastOptions) => string;
  success: (title: ReactNode, options?: ToastOptions) => string;
  error: (title: ReactNode, options?: ToastOptions) => string;
  warning: (title: ReactNode, options?: ToastOptions) => string;
  loading: (title: ReactNode, options?: ToastOptions) => string;
  /** Renders `content` in place of the default chrome, inside the same stack. */
  custom: (content: ReactNode, options?: ToastOptions) => string;
  dismiss: (id?: string) => void;
};

const base = (title: ReactNode, options: ToastOptions = {}) =>
  upsert("default", title, null, options);

export const toast: ToastFn = Object.assign(base, {
  default: base,
  success: (title: ReactNode, options: ToastOptions = {}) =>
    upsert("success", title, null, options),
  error: (title: ReactNode, options: ToastOptions = {}) => upsert("error", title, null, options),
  warning: (title: ReactNode, options: ToastOptions = {}) =>
    upsert("warning", title, null, options),
  loading: (title: ReactNode, options: ToastOptions = {}) =>
    upsert("loading", title, null, options),
  custom: (content: ReactNode, options: ToastOptions = {}) =>
    upsert("default", null, content, options),
  dismiss: dismissToast,
});
