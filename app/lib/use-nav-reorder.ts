/**
 * Pointer- and keyboard-driven reordering for the sidebar's primary nav.
 *
 * Two things move: a whole group, grabbed by the handle in its header (the
 * Figma nav's `ChevronsUpDown`, 7358:5406), and a single row, grabbed anywhere
 * on the row itself. A row can leave its group for another one; the groups
 * themselves only ever change places.
 *
 * ## Why this is hand-written rather than a sortable library
 *
 * The nav is not a uniform list. A run is a divider, an optional header and a
 * variable number of rows, and dragging a group has to move all of them as one
 * body while a row slips between them. List libraries model exactly one flat
 * collection of equal citizens, so either the groups stop being real (nested
 * lists, two libraries, a synthetic flattening) or the divider and header stop
 * being real (drawn as decoration outside the list, which breaks the drop
 * geometry). Nine rows of known height is not enough list to be worth bending
 * either way around, and this file is smaller than the adapter would be.
 *
 * ## Why nothing re-renders during a drag
 *
 * React state changes exactly twice per drag: once to lift the dragged body,
 * once to commit the result. Everything between is `style.transform` written
 * straight onto the DOM nodes. That is not a micro-optimisation - it is what
 * makes the geometry tractable. Every measurement here is `offsetTop` /
 * `offsetHeight`, which report *layout* position and are therefore blind to the
 * transforms this module is applying. Measure once at grab time and the same
 * numbers stay true for the whole gesture, however far anything has been
 * translated. Re-order the React list mid-drag instead and every frame has to
 * unpick its own transforms before it can measure anything.
 *
 * The displaced rows animate for free: they carry a `transform` transition, so
 * assigning a new offset glides them. The dragged body carries none - it is
 * pinned to the pointer, and a transition there would put it behind the finger.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import {
  findNavRow,
  moveNavGroup,
  moveNavRow,
  sameNavLayout,
  type NavLayout,
  type NavRowAddress,
} from "~/lib/nav-order";

/** Marks every element belonging to a group's run: its divider, header and rows. */
export const NAV_GROUP_ATTR = "data-nav-group";
/** Marks a row, by its label. Rows are the only run members that move on their own. */
export const NAV_ROW_ATTR = "data-nav-row";

/**
 * How far the pointer travels before a press becomes a drag.
 *
 * A row is a link, so this is the whole difference between following it and
 * moving it. Four pixels is under the slop a click already tolerates, so an
 * ordinary click never crosses it, and a deliberate drag crosses it within the
 * first frame or two of movement.
 */
const DRAG_THRESHOLD_PX = 4;

/** Tokens, resolved by the element: the same 180ms hover/press curve the rail uses elsewhere. */
const SHIFT_TRANSITION = "transform var(--duration-base) var(--ease-out)";

export type NavDragging = { kind: "group" | "row"; key: string };

type Slot = {
  /** Layout Y at which the dragged body's top edge would come to rest. */
  y: number;
  /** Row drags: the group receiving the row. Group drags: unused. */
  groupKey: string;
  /** Row drags: slot within `groupKey`. Group drags: slot among the groups. */
  index: number;
};

type Geometry = {
  /** The run being carried, in DOM order. */
  body: HTMLElement[];
  /** Everything else that can be displaced by it. */
  others: HTMLElement[];
  originTop: number;
  /** The body's height plus the gap it vacates - what everything it passes shifts by. */
  extent: number;
  slots: Slot[];
};

type Session = Geometry & {
  kind: "group" | "row";
  /** Group key for a group drag, row label for a row drag. */
  key: string;
  /** The group the dragged thing started in. */
  groupKey: string;
  /** Row drags only: where the row started. */
  from: NavRowAddress | null;
  pointerId: number;
  startY: number;
  started: boolean;
  nav: HTMLElement;
  slot: Slot | null;
  reduceMotion: boolean;
};

/**
 * Stable listener identities plus a mutable box holding the current render's
 * handlers. See `handlersRef` for why the listeners cannot be the handlers.
 */
type GestureHandlers = {
  move: (event: PointerEvent) => void;
  up: (event: PointerEvent) => void;
  key: (event: KeyboardEvent) => void;
  latest: {
    move: (event: PointerEvent) => void;
    up: (event: PointerEvent) => void;
    key: (event: KeyboardEvent) => void;
  };
};

const noop = () => {};

export type UseNavReorderOptions = {
  layout: NavLayout;
  /** Off for the icons-only rail: no headers to grab, and no group names to move between. */
  enabled: boolean;
  onChange: (next: NavLayout) => void;
  /** A group's visible name, for the live region: keys are slugs, and slugs do not read aloud. */
  groupName?: (key: string) => string;
  lockedGroups?: readonly string[];
};

export function useNavReorder({ layout, enabled, onChange, groupName, lockedGroups = [] }: UseNavReorderOptions) {
  const navRef = useRef<HTMLElement | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const suppressClickRef = useRef(false);
  const [dragging, setDragging] = useState<NavDragging | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // Read through refs inside the gesture handlers: they run from listeners that
  // outlive the render that attached them, and must see the layout as it is
  // when the finger lifts rather than as it was when the finger went down.
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const groupNameRef = useRef(groupName);
  groupNameRef.current = groupName;
  const lockedRef = useRef(lockedGroups);
  lockedRef.current = lockedGroups;

  const nameOfGroup = useCallback((key: string) => groupNameRef.current?.(key) ?? key, []);

  const announce = useCallback(
    (next: NavLayout, label: string, containerKey: string) => {
      const at = findNavRow(next, label);
      if (!at) return;
      const group = next.find((entry) => entry.key === at.groupKey);
      const where = nameOfGroup(containerKey);
      setAnnouncement(
        `${label} moved to position ${at.index + 1} of ${group?.items.length ?? 0} in ${where}`,
      );
    },
    [nameOfGroup],
  );

  const commit = useCallback((next: NavLayout) => {
    if (sameNavLayout(next, layoutRef.current)) return false;
    onChangeRef.current(next);
    return true;
  }, []);

  /* ------------------------------------------------------------------ gesture */

  /**
   * One set of listener identities for the life of the hook.
   *
   * They cannot be the handlers themselves: a drag re-renders once, at lift, so
   * a handler captured at `pointerdown` is a different function object by
   * `pointerup` and `removeEventListener` would silently miss it - leaving a
   * live `pointermove` listener behind for every drag the reader ever makes.
   * These wrappers are created once and forward to whatever the current render
   * produced.
   */
  const handlersRef = useRef<GestureHandlers | null>(null);
  if (handlersRef.current === null) {
    const latest: GestureHandlers["latest"] = { move: noop, up: noop, key: noop };
    handlersRef.current = {
      latest,
      move: (event) => latest.move(event),
      up: (event) => latest.up(event),
      key: (event) => latest.key(event),
    };
  }
  const handlers = handlersRef.current;

  const detach = useCallback(() => {
    window.removeEventListener("pointermove", handlers.move);
    window.removeEventListener("pointerup", handlers.up);
    window.removeEventListener("pointercancel", handlers.up);
    window.removeEventListener("keydown", handlers.key);
  }, [handlers]);

  /**
   * Transitions a finished drag still owes its elements, held until a frame has
   * passed. A drag started inside that frame settles the debt first: otherwise
   * the previous gesture's pending restore lands in the middle of the new one
   * and strips the glide off rows that are already moving.
   */
  const pendingCleanupRef = useRef<(() => void) | null>(null);
  const settlePendingCleanup = useCallback(() => {
    const pending = pendingCleanupRef.current;
    if (!pending) return;
    pendingCleanupRef.current = null;
    pending();
  }, []);

  const endSession = useCallback((session: Session, changed: boolean) => {
    const all = [...session.body, ...session.others];
    const restore = () => {
      for (const el of all) el.style.transition = "";
    };
    if (changed || session.reduceMotion) {
      // The body already sits where the new layout will put it, and so does
      // every row it displaced, so the transforms have to come off without
      // animating - otherwise each element travels its offset twice, once as
      // layout and once as a transition. Killing the transitions and flushing
      // layout in the same frame is what stops that second journey.
      for (const el of all) {
        el.style.transition = "none";
        el.style.transform = "";
      }
      void session.nav.offsetHeight;
      pendingCleanupRef.current = restore;
      requestAnimationFrame(settlePendingCleanup);
    } else {
      // Nothing moved, so the body travels home under its own power while the
      // rows it had pushed aside snap back with no journey to make.
      for (const el of session.others) {
        el.style.transition = "none";
        el.style.transform = "";
      }
      void session.nav.offsetHeight;
      for (const el of session.others) el.style.transition = "";
      for (const el of session.body) {
        el.style.transition = SHIFT_TRANSITION;
        el.style.transform = "";
      }
      pendingCleanupRef.current = restore;
      window.setTimeout(settlePendingCleanup, 240);
    }
    document.body.style.removeProperty("cursor");
    document.body.style.removeProperty("user-select");
    sessionRef.current = null;
    setDragging(null);
  }, [settlePendingCleanup]);

  /** Let the click that follows an aborted or completed drag die, then re-arm. */
  const releaseClickGuard = useCallback(() => {
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
  }, []);

  handlers.latest.move = (event: PointerEvent) => {
    const session = sessionRef.current;
    if (!session || event.pointerId !== session.pointerId) return;
    const dy = event.clientY - session.startY;

    if (!session.started) {
      if (Math.abs(dy) < DRAG_THRESHOLD_PX) return;
      session.started = true;
      suppressClickRef.current = true;
      document.body.style.cursor = "grabbing";
      document.body.style.userSelect = "none";
      if (!session.reduceMotion) {
        for (const el of session.others) el.style.transition = SHIFT_TRANSITION;
      }
      setDragging({ kind: session.kind, key: session.key });
    }
    if (event.cancelable) event.preventDefault();

    const slot = nearestSlot(session, session.originTop + dy);
    session.slot = slot;

    for (const el of session.body) el.style.transform = `translateY(${dy}px)`;

    // Everything the body has travelled past moves one body-height the other
    // way. `offsetTop` is the element's laid-out position, so it keeps
    // reporting where the element belongs however far it is currently
    // translated - which is what makes this safe to recompute every frame.
    for (const el of session.others) {
      const top = el.offsetTop;
      let shift = 0;
      if (top > session.originTop && top < slot.y) shift = -session.extent;
      else if (top >= slot.y && top < session.originTop) shift = session.extent;
      el.style.transform = shift === 0 ? "" : `translateY(${shift}px)`;
    }
  };

  handlers.latest.up = (event: PointerEvent) => {
    const session = sessionRef.current;
    if (!session || event.pointerId !== session.pointerId) return;
    detach();

    if (!session.started) {
      sessionRef.current = null;
      return;
    }

    // Worked out before anything is committed, because the drop has to be
    // wound up in one paint: the body is currently parked over its target by
    // transform alone, so clearing that transform and re-laying the list out
    // have to happen in the same frame or the row is seen back in its old place
    // for one of them.
    const slot = session.slot;
    const next =
      slot && event.type === "pointerup"
        ? session.kind === "group"
          ? moveNavGroup(
              layoutRef.current,
              layoutRef.current.findIndex((group) => group.key === session.groupKey),
              slot.index,
            )
          : session.from
            ? moveNavRow(layoutRef.current, session.from, {
                groupKey: slot.groupKey,
                index: slot.index,
              })
            : null
        : null;
    const changed = next !== null && !sameNavLayout(next, layoutRef.current);

    // Transforms off first (`changed` tells `endSession` not to animate them
    // away), then the new order flushed synchronously behind them.
    endSession(session, changed);
    if (changed && next) {
      flushSync(() => onChangeRef.current(next));
      if (session.kind === "group") {
        const at = next.findIndex((group) => group.key === session.groupKey);
        setAnnouncement(
          `${nameOfGroup(session.groupKey)} moved to position ${at + 1} of ${next.length}`,
        );
      } else if (slot) {
        announce(next, session.key, slot.groupKey);
      }
    }

    // The row is a link. A gesture that moved it must not also follow it, and
    // the click arrives after this handler, so the guard drops a tick later.
    releaseClickGuard();
  };

  handlers.latest.key = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    const session = sessionRef.current;
    if (!session) return;
    event.preventDefault();
    detach();
    session.slot = null;
    endSession(session, false);
    // The finger is still down: the guard has to survive until its pointerup.
    window.addEventListener("pointerup", releaseClickGuard, { once: true });
  };

  const beginSession = useCallback(
    (event: React.PointerEvent<HTMLElement>, kind: "group" | "row", key: string) => {
      if (!enabledRef.current) return;
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const nav = navRef.current;
      if (!nav || sessionRef.current) return;
      // Anything the last drag still owes its elements is paid before this one
      // measures, so no restore lands mid-gesture and no element is measured
      // while it is still carrying the previous drag's transition.
      settlePendingCleanup();

      const measured = measure(nav, layoutRef.current, kind, key, lockedRef.current);
      if (!measured) return;

      sessionRef.current = {
        kind,
        key,
        groupKey: measured.groupKey,
        from: measured.from,
        pointerId: event.pointerId,
        startY: event.clientY,
        started: false,
        nav,
        slot: null,
        reduceMotion:
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        ...measured.geometry,
      };

      window.addEventListener("pointermove", handlers.move, { passive: false });
      window.addEventListener("pointerup", handlers.up);
      window.addEventListener("pointercancel", handlers.up);
      window.addEventListener("keydown", handlers.key);
    },
    [handlers, settlePendingCleanup],
  );

  // Unmounting mid-drag - a route change under the reader's finger - has to put
  // the document back: the grabbing cursor and the suppressed selection are set
  // on `document.body`, which outlives this rail.
  useEffect(
    () => () => {
      detach();
      settlePendingCleanup();
      if (sessionRef.current) {
        document.body.style.removeProperty("cursor");
        document.body.style.removeProperty("user-select");
        sessionRef.current = null;
      }
    },
    [detach, settlePendingCleanup],
  );

  /* ----------------------------------------------------------------- keyboard */

  const moveGroupByKey = useCallback(
    (groupKey: string, direction: -1 | 1) => {
      const current = layoutRef.current;
      const from = current.findIndex((group) => group.key === groupKey);
      if (from < 0) return false;
      // Insertion points, not indices: one place earlier is `from - 1`, one
      // place later is `from + 2` - past the neighbour that is about to move up.
      const next = moveNavGroup(current, from, direction === -1 ? from - 1 : from + 2);
      const changed = commit(next);
      if (changed) {
        const at = next.findIndex((group) => group.key === groupKey);
        setAnnouncement(`${nameOfGroup(groupKey)} moved to position ${at + 1} of ${next.length}`);
      }
      return changed;
    },
    [commit, nameOfGroup],
  );

  const moveRowByKey = useCallback(
    (label: string, direction: -1 | 1) => {
      const current = layoutRef.current;
      const from = findNavRow(current, label);
      if (!from) return false;
      const groupIndex = current.findIndex((group) => group.key === from.groupKey);
      const group = current[groupIndex];
      const neighbour = (step: -1 | 1) => {
        for (let i = groupIndex + step; i >= 0 && i < current.length; i += step) {
          if (!lockedRef.current.includes(current[i].key)) return current[i];
        }
        return undefined;
      };

      let to: NavRowAddress;
      if (direction === -1) {
        if (from.index > 0) to = { groupKey: from.groupKey, index: from.index - 1 };
        else {
          const previous = neighbour(-1);
          if (!previous) return false;
          to = { groupKey: previous.key, index: previous.items.length };
        }
      } else if (from.index < group.items.length - 1) {
        to = { groupKey: from.groupKey, index: from.index + 2 };
      } else {
        const following = neighbour(1);
        if (!following) return false;
        to = { groupKey: following.key, index: 0 };
      }

      const next = moveNavRow(current, from, to);
      const changed = commit(next);
      if (changed) announce(next, label, to.groupKey);
      return changed;
    },
    [announce, commit],
  );

  /* ------------------------------------------------------------------- props */

  const groupHandleProps = useCallback(
    (groupKey: string) => ({
      onPointerDown: (event: React.PointerEvent<HTMLElement>) =>
        beginSession(event, "group", groupKey),
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        if (!enabled) return;
        const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        if (direction === 0) return;
        event.preventDefault();
        moveGroupByKey(groupKey, direction);
      },
    }),
    [beginSession, enabled, moveGroupByKey],
  );

  const rowProps = useCallback(
    (label: string) => ({
      onPointerDown: (event: React.PointerEvent<HTMLElement>) => beginSession(event, "row", label),
      onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
        // Alt, because the bare arrows belong to the page: they scroll, and in
        // a rail of links they are how a screen reader walks between them.
        if (!enabled || !event.altKey) return;
        const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
        if (direction === 0) return;
        event.preventDefault();
        moveRowByKey(label, direction);
      },
      onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
        if (!suppressClickRef.current) return;
        event.preventDefault();
        event.stopPropagation();
      },
    }),
    [beginSession, enabled, moveRowByKey],
  );

  return { navRef, dragging, announcement, groupHandleProps, rowProps };
}

/* -------------------------------------------------------------------- geometry */

function navChildren(nav: HTMLElement): HTMLElement[] {
  return Array.from(nav.children).filter((el): el is HTMLElement => el instanceof HTMLElement);
}

/**
 * The gap the nav's flex column puts between its children, read off the layout
 * rather than restated from the class list: a row that leaves also takes one
 * gap with it, so this number is part of every extent and every trailing slot.
 */
function measureGap(children: HTMLElement[]): number {
  for (let i = 1; i < children.length; i += 1) {
    const gap = children[i].offsetTop - (children[i - 1].offsetTop + children[i - 1].offsetHeight);
    if (gap > 0) return gap;
  }
  return 0;
}

type Run = { key: string; elements: HTMLElement[] };

function runsOf(children: HTMLElement[], layout: NavLayout): Run[] {
  const byKey = new Map<string, HTMLElement[]>();
  for (const el of children) {
    const key = el.getAttribute(NAV_GROUP_ATTR);
    if (!key) continue;
    const run = byKey.get(key);
    if (run) run.push(el);
    else byKey.set(key, [el]);
  }
  return layout
    .map((group) => ({ key: group.key, elements: byKey.get(group.key) ?? [] }))
    .filter((run) => run.elements.length > 0);
}

function extentOf(elements: HTMLElement[], gap: number): number {
  const first = elements[0];
  const last = elements[elements.length - 1];
  return last.offsetTop + last.offsetHeight - first.offsetTop + gap;
}

/**
 * Where a row could come to rest, in layout coordinates.
 *
 * There is one slot before every row, one after each group's last row, and -
 * for a group whose rows have all been dragged away - one under its header, so
 * an emptied group can be filled again.
 */
function rowSlots(runs: Run[], layout: NavLayout, gap: number, locked: readonly string[]): Slot[] {
  const slots: Slot[] = [];
  for (const group of layout) {
    const run = runs.find((entry) => entry.key === group.key);
    if (!run || locked.includes(group.key)) continue;
    const rows = run.elements.filter((el) => el.hasAttribute(NAV_ROW_ATTR));
    if (rows.length === 0) {
      const anchor = run.elements[run.elements.length - 1];
      slots.push({ y: anchor.offsetTop + anchor.offsetHeight + gap, groupKey: group.key, index: 0 });
      continue;
    }
    rows.forEach((row, index) => slots.push({ y: row.offsetTop, groupKey: group.key, index }));
    const last = rows[rows.length - 1];
    slots.push({
      y: last.offsetTop + last.offsetHeight + gap,
      groupKey: group.key,
      index: rows.length,
    });
  }
  return slots;
}

function groupSlots(runs: Run[], gap: number): Slot[] {
  const slots: Slot[] = runs.map((run, index) => ({
    y: run.elements[0].offsetTop,
    groupKey: run.key,
    index,
  }));
  const last = runs[runs.length - 1];
  const lastEl = last.elements[last.elements.length - 1];
  slots.push({ y: lastEl.offsetTop + lastEl.offsetHeight + gap, groupKey: "", index: runs.length });
  return slots;
}

function measure(
  nav: HTMLElement,
  layout: NavLayout,
  kind: "group" | "row",
  key: string,
  locked: readonly string[],
): { groupKey: string; from: NavRowAddress | null; geometry: Geometry } | null {
  const children = navChildren(nav);
  const gap = measureGap(children);
  const runs = runsOf(children, layout);
  if (runs.length === 0) return null;

  if (kind === "group") {
    const run = runs.find((entry) => entry.key === key);
    if (!run) return null;
    const body = run.elements;
    return {
      groupKey: key,
      from: null,
      geometry: {
        body,
        // Only run members can be displaced. Home and the Chat action sit above
        // the first divider, belong to no group, and are never a drop target.
        others: children.filter((el) => el.hasAttribute(NAV_GROUP_ATTR) && !body.includes(el)),
        originTop: body[0].offsetTop,
        extent: extentOf(body, gap),
        slots: groupSlots(runs, gap),
      },
    };
  }

  const row = children.find((el) => el.getAttribute(NAV_ROW_ATTR) === key);
  if (!row) return null;
  const from = findNavRow(layout, key);
  if (!from) return null;
  return {
    groupKey: from.groupKey,
    from,
    geometry: {
      body: [row],
      others: children.filter((el) => el.hasAttribute(NAV_GROUP_ATTR) && el !== row),
      originTop: row.offsetTop,
      extent: row.offsetHeight + gap,
      slots: rowSlots(runs, layout, gap, locked),
    },
  };
}

/**
 * The slot the dragged body is closest to actually landing in.
 *
 * A slot's `y` is read off the list as it stands, so a slot *below* the body
 * overstates where the body would end up by exactly one body-height: the body
 * vacates that much before it arrives. Comparing against the corrected landing
 * position rather than the raw slot is what makes the choice symmetrical, and
 * what stops a downward drag needing a whole extra body-height of travel before
 * it commits to the slot the reader is already over.
 */
function nearestSlot(session: Session, top: number): Slot {
  return session.slots[
    nearestSlotIndex(session.slots, session.originTop, session.extent, top)
  ];
}

/**
 * Exported for its own test: it is the only arithmetic in this file that a
 * headless DOM cannot exercise, since every other measurement here reads a
 * layout jsdom does not perform.
 */
export function nearestSlotIndex(
  slots: readonly { y: number }[],
  originTop: number,
  extent: number,
  top: number,
): number {
  let best = 0;
  let bestDistance = Infinity;
  slots.forEach((slot, index) => {
    const landing = slot.y > originTop ? slot.y - extent : slot.y;
    const distance = Math.abs(landing - top);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}
