import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { Pin, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRevalidator, useRouteLoaderData } from "react-router";
import { toast } from "~/components/ui/organisms/toaster";
import { pinKey, type PinItemType, type PinLabel } from "~/lib/pin-types";
import type { loader as rootLoader } from "~/root";

type PinnableItem = { id: string; pinned?: boolean; title?: string };

type PinState = {
  overrides: Record<string, boolean>;
  pending: Record<string, number>;
  labels: Record<string, PinLabel>;
  settledAt: Record<string, number>;
  serverVersion: number;
  serverKeys: ReadonlySet<string> | null;
  serverPins: readonly PinLabel[] | null;
};

const EMPTY_STATE: PinState = {
  overrides: {},
  pending: {},
  labels: {},
  settledAt: {},
  serverVersion: 0,
  serverKeys: null,
  serverPins: null,
};

let state: PinState = EMPTY_STATE;
let retriedMissingPins = false;
let pinOwner: string | null | undefined;
const listeners = new Set<() => void>();

function setState(update: (current: PinState) => PinState) {
  state = update(state);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getSnapshot = () => state;
const getServerSnapshot = () => EMPTY_STATE;

export function resetPinStore() {
  state = EMPTY_STATE;
  retriedMissingPins = false;
}

export function claimMissingPinsRetry(): boolean {
  if (retriedMissingPins) return false;
  retriedMissingPins = true;
  return true;
}

function withCount(record: Record<string, number>, key: string, delta: number) {
  const count = (record[key] ?? 0) + delta;
  return count > 0 ? { ...record, [key]: count } : without(record, key);
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const next = { ...record };
  delete next[key];
  return next;
}

function reconcileWithServer(current: PinState, pins: readonly PinLabel[]): PinState {
  const serverVersion = current.serverVersion + 1;
  const serverKeys = new Set(pins.map((pin) => pinKey(pin.itemType, pin.itemId)));
  const overrides = { ...current.overrides };
  const labels = { ...current.labels };
  const settledAt = { ...current.settledAt };
  for (const [key, settledVersion] of Object.entries(current.settledAt)) {
    if (current.pending[key]) continue;
    const agrees = serverKeys.has(key) === overrides[key];
    if (!agrees && settledVersion + 1 >= serverVersion) continue;
    delete overrides[key];
    delete labels[key];
    delete settledAt[key];
  }
  return { ...current, overrides, labels, settledAt, serverVersion, serverKeys, serverPins: pins };
}

export function usePinServerSync(
  serverPins: readonly PinLabel[] | null | undefined,
  userId?: string | null,
) {
  useEffect(() => {
    if (pinOwner !== undefined && userId !== pinOwner) resetPinStore();
    pinOwner = userId;
  }, [userId]);

  useEffect(() => {
    if (serverPins == null) return;
    retriedMissingPins = false;
    setState((current) => reconcileWithServer(current, serverPins));
  }, [serverPins]);
}

function usePinSnapshot() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function useServerPins(): readonly PinLabel[] | null | undefined {
  const rootPins = useRouteLoaderData<typeof rootLoader>("root")?.pins;
  const lastGood = usePinSnapshot().serverPins;
  return rootPins ?? lastGood ?? rootPins;
}

export function usePins() {
  const { revalidate } = useRevalidator();
  const snapshot = usePinSnapshot();
  const { t } = useTranslation();

  const isPinned = useCallback(
    (itemType: PinItemType, item: PinnableItem) =>
      snapshot.overrides[pinKey(itemType, item.id)] ??
      snapshot.serverKeys?.has(pinKey(itemType, item.id)) ??
      item.pinned === true,
    [snapshot.overrides, snapshot.serverKeys],
  );

  const optimisticPins = useMemo(
    () =>
      Object.entries(snapshot.labels)
        .filter(([key]) => snapshot.overrides[key] === true)
        .map(([, label]) => label),
    [snapshot.labels, snapshot.overrides],
  );

  const togglePin = useCallback(
    async (itemType: PinItemType, item: PinnableItem) => {
      const key = pinKey(itemType, item.id);
      if (state.pending[key]) return;
      const previous = state.overrides[key];
      const previousSettledAt = state.settledAt[key];
      const previousLabel = state.labels[key];
      const next = !(
        previous ??
        state.serverKeys?.has(key) ??
        item.pinned === true
      );

      setState((current) => ({
        ...current,
        overrides: { ...current.overrides, [key]: next },
        pending: withCount(current.pending, key, 1),
        settledAt: without(current.settledAt, key),
        labels:
          next && item.title
            ? {
                ...current.labels,
                [key]: { itemType, itemId: item.id, title: item.title },
              }
            : current.labels,
      }));

      try {
        const response = await fetch("/api/pins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ itemType, itemId: item.id, pinned: next }),
        });
        if (!response.ok) throw new Error(response.statusText);
        setState((current) => ({
          ...current,
          settledAt: { ...current.settledAt, [key]: current.serverVersion },
        }));
        void revalidate();
      } catch {
        setState((current) => {
          if (current.overrides[key] !== next) return current;
          return {
          ...current,
          overrides:
            previous === undefined
              ? without(current.overrides, key)
              : { ...current.overrides, [key]: previous },
          settledAt:
            previousSettledAt === undefined
              ? without(current.settledAt, key)
              : { ...current.settledAt, [key]: previousSettledAt },
          labels:
            previousLabel === undefined
              ? without(current.labels, key)
              : { ...current.labels, [key]: previousLabel },
          };
        });
        toast.error(t("pins.updateFailed", "Could not update the pin. Please try again."));
      } finally {
        setState((current) => ({ ...current, pending: withCount(current.pending, key, -1) }));
      }
    },
    [revalidate, t],
  );

  return useMemo(
    () => ({ isPinned, togglePin, optimisticPins }),
    [isPinned, togglePin, optimisticPins],
  );
}

export type PinControls = {
  isPinned: (item: PinnableItem) => boolean;
  toggle: (item: PinnableItem) => void;
  menuItem: (item: PinnableItem & { name: string }) => {
    icon: LucideIcon;
    label: string;
    onClick: () => void;
  };
};

export function usePinControls(itemType: PinItemType): PinControls {
  const pins = usePins();
  const { t } = useTranslation();
  return useMemo(
    () => ({
      isPinned: (item: PinnableItem) => pins.isPinned(itemType, item),
      toggle: (item: PinnableItem) => {
        void pins.togglePin(itemType, item);
      },
      menuItem: (item: PinnableItem & { name: string }) => ({
        icon: Pin,
        label: pins.isPinned(itemType, item) ? t("common.unpin", "Unpin") : t("common.pin", "Pin"),
        onClick: () => void pins.togglePin(itemType, { ...item, title: item.name }),
      }),
    }),
    [pins, itemType, t],
  );
}
