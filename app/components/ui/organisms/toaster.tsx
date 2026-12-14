/**
 * The app's toast viewport. Mounted once, in `root.tsx`.
 *
 * Everything user-facing about this component follows Emil Kowalski's
 * "Building a toast component" (https://emilkowal.ski/ui/building-a-toast-component)
 * and the Sonner architecture it describes:
 *
 * - state lives in an observable module store, not context, so `toast()` is a
 *   plain function callable from anywhere (see `~/lib/toast-store`)
 * - motion is CSS transitions rather than keyframes, so a toast that is still
 *   animating when the next one arrives retargets instead of restarting
 * - toasts stack with a lift and a scale step, and fan out on hover
 * - timers pause on hover AND on a hidden tab, so nothing dismisses unseen
 * - swipe dismisses on distance or on velocity, so a flick is enough
 *
 * `toast` is re-exported here so callers need one import.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { FocusScope } from "@radix-ui/react-focus-scope";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import { useOverlayContainer } from "~/components/ui/atoms/portal";
import { Spinner } from "~/components/ui/atoms/spinner";
import {
  dismissToast,
  getToastsServerSnapshot,
  getToastsSnapshot,
  removeToast,
  subscribeToasts,
  type ToastRecord,
  type ToastTone,
} from "~/lib/toast-store";
import {
  toastGapFillHeight,
  toastGeometry,
  type ToastGeometry,
} from "~/lib/toast-stack";
import { cn } from "~/utils/cn";

export { toast } from "~/lib/toast-store";
export type { ToastAction, ToastOptions, ToastTone } from "~/lib/toast-store";

/**
 * How long a dismissed toast stays mounted so its exit can play. Tracks
 * `--duration-slow` in `app.css`; this is an unmount timer rather than a
 * visual value, which is why it is a plain number here.
 */
const EXIT_MS = 260;

/** Downward drag past this many pixels dismisses. */
const SWIPE_THRESHOLD_PX = 45;

/** ...as does any downward flick faster than this, in px per ms. */
const SWIPE_VELOCITY = 0.11;

/** Upward drag is resisted rather than blocked; nothing stops dead in reality. */
const UPWARD_DAMPING = 0.35;

/** Focuses the stack, so the actions in a run toast stay keyboard-reachable. */
const FOCUS_HOTKEY = "F8";

/** An open dialog traps focus, so the hotkey has to borrow it (see `borrowed` below). */
const OPEN_DIALOG = "[role=dialog][data-state=open],[role=alertdialog][data-state=open]";

const TONE_COLOR: Record<ToastTone, string> = {
  default: "var(--text-muted)",
  success: "var(--accent-green)",
  error: "var(--accent-red)",
  warning: "var(--accent-yellow)",
  loading: "var(--text-muted)",
};

/** `centered` drops the nudge that lines the icon up with a first line of text that wraps. */
function ToneIcon({ tone, centered = false }: { tone: ToastTone; centered?: boolean }) {
  const color = TONE_COLOR[tone];
  const offset = centered ? null : "mt-px";
  if (tone === "loading") return <Spinner className={cn(offset, "size-4 shrink-0 text-[var(--text-muted)]")} />;
  const Icon =
    tone === "success" ? CheckCircle2 : tone === "error" ? XCircle : tone === "warning" ? AlertTriangle : Info;
  return <Icon className={cn(offset, "size-4 shrink-0")} style={{ color }} strokeWidth={2.2} aria-hidden />;
}

/** Pauses dismiss timers while the tab is in the background. */
function useIsDocumentHidden(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const onChange = () => setHidden(document.hidden);
    onChange();
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return hidden;
}

/**
 * The app's toast stack, mounted once at the root. Call `toast()` from
 * anywhere to confirm what just happened.
 *
 * There is one toast system. `toast()` is a plain function, so any code can
 * raise a toast without a provider, a hook, or a prop. `toast.success`,
 * `toast.error`, `toast.warning`, and `toast.loading` set the tone, and
 * `toast.custom` renders your own content in the stack. Import `toast` from the
 * same module as `Toaster`.
 *
 * Toasts confirm and report; a decision that must be made before anything
 * else can happen belongs in a `Modal`, and anything that must be read belongs
 * on the page. An action on a toast follows up on something already under way,
 * such as View run. The one decision a toast carries is a run's: when a run
 * pauses for its approval step or its file-upload step, the toast offers
 * Approve and Reject, or Upload, to the person who started it, and stays until
 * they act, so they can answer without leaving what they are doing.
 *
 * Give a failure toast a way forward: a description that says what to do
 * next, or an action that goes there, such as Resume or View run. A toast that
 * only says something broke leaves someone to act with no information.
 *
 * A toast dismisses itself after four seconds; pass `duration: null` to keep
 * it until someone dismisses it. Hovering the stack fans it out and pauses
 * every timer, as does switching to another tab, and dragging a toast down
 * dismisses it. Pass the `id` of a toast that is still showing to update it in
 * place, for example to follow a run from loading to its result. F8 moves
 * focus to the stack, so its actions stay reachable from the keyboard.
 */
export function Toaster() {
  const { t } = useTranslation("common");
  const toasts = useSyncExternalStore(subscribeToasts, getToastsSnapshot, getToastsServerSnapshot);
  const [expanded, setExpanded] = useState(false);
  const documentHidden = useIsDocumentHidden();
  const [heights, setHeights] = useState<Record<string, number>>({});
  const regionRef = useRef<HTMLElement>(null);
  const fullscreen = useOverlayContainer();

  const reportHeight = useCallback((id: string, height: number) => {
    setHeights((prev) => (prev[id] === height ? prev : { ...prev, [id]: height }));
  }, []);

  // True while the hotkey has taken focus out of an open dialog. The dialog's focus trap would
  // pull it straight back, so the toaster mounts a focus scope of its own: Radix keeps one stack
  // of scopes and only the newest traps, which pauses the dialog's until focus leaves the toasts.
  const [borrowed, setBorrowed] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== FOCUS_HOTKEY) return;
      if (document.querySelector(OPEN_DIALOG)) setBorrowed(true);
      else regionRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const region = regionRef.current;
    if (!borrowed || !region) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !region.contains(event.target as Node)) return;
      // Captured on window, ahead of the dialog's own Escape listener on document, so Escape
      // here goes back into the dialog instead of closing it.
      event.preventDefault();
      event.stopPropagation();
      setBorrowed(false);
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget;
      if (next instanceof Node && !region.contains(next)) setBorrowed(false);
    };
    // A toast that leaves with focus inside drops it on <body>; keep it in the stack instead.
    const observer = new MutationObserver(() => {
      if (document.activeElement === document.body) region.focus();
    });
    window.addEventListener("keydown", onKeyDown, true);
    region.addEventListener("focusout", onFocusOut);
    observer.observe(region, { childList: true, subtree: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      region.removeEventListener("focusout", onFocusOut);
      observer.disconnect();
    };
  }, [borrowed]);

  // Drop measurements for toasts that are gone, so the map cannot grow forever.
  useEffect(() => {
    setHeights((prev) => {
      const live = new Set(toasts.map((t) => t.id));
      const next: Record<string, number> = {};
      let changed = false;
      for (const [id, height] of Object.entries(prev)) {
        if (live.has(id)) next[id] = height;
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [toasts]);

  // Collapse once the stack empties, so the next toast opens collapsed.
  useEffect(() => {
    if (toasts.length === 0) setExpanded(false);
  }, [toasts.length]);

  // Ids already on screen. A toast whose tone flips to or from error moves to
  // the other live region, which remounts it; it must not replay its entrance.
  const shownRef = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    shownRef.current = new Set(toasts.map((t) => t.id));
  }, [toasts]);

  // The newest toast is the front of the stack: full size, at the bottom.
  const frontFirst = [...toasts].reverse();
  const active = frontFirst.filter((record) => !record.dismissed);
  const frontHeight = active.length > 0 ? (heights[active[0].id] ?? 0) : 0;

  const geometryById = new Map<string, ToastGeometry>();
  let heightsBefore = 0;
  active.forEach((record, index) => {
    geometryById.set(
      record.id,
      toastGeometry({ index, total: active.length, expanded, frontHeight, heightsBefore }),
    );
    heightsBefore += heights[record.id] ?? frontHeight;
  });

  // One stack on screen, two live regions underneath it. Both lists are
  // zero-height positioning roots at the same spot, so every toast lands
  // exactly where a single list would put it.
  const list = (records: ToastRecord[]) =>
    records.length > 0 ? (
      <ol className="relative m-0 list-none p-0">
        {records.map((record) => (
          <ToastItem
            key={record.id}
            record={record}
            geometry={geometryById.get(record.id) ?? null}
            expanded={expanded}
            paused={expanded || documentHidden}
            enter={!shownRef.current.has(record.id)}
            dismissLabel={t("toast.dismiss", "Dismiss notification")}
            onHeight={reportHeight}
          />
        ))}
      </ol>
    ) : null;

  // Empty on purpose: mounting it is what pauses the dialog's trap.
  const borrowScope = borrowed ? (
    <FocusScope
      hidden
      onMountAutoFocus={(event) => {
        event.preventDefault();
        regionRef.current?.focus();
      }}
      onUnmountAutoFocus={(event) => {
        // Radix hands focus back to where the hotkey was pressed. Only do that when focus would
        // otherwise sit behind the dialog; a press or Tab into the dialog already put it back.
        const active = document.activeElement;
        if (!document.querySelector(OPEN_DIALOG) || active?.closest(OPEN_DIALOG)) event.preventDefault();
      }}
    />
  ) : null;

  const region = (
    <section
      ref={regionRef}
      tabIndex={-1}
      // Modal reads a press or focus in here as not outside the dialog.
      data-echo-toaster=""
      aria-label={t("toast.regionLabel", "Notifications ({{hotkey}})", { hotkey: FOCUS_HOTKEY })}
      // An open side panel pushes the stack left of itself (see ~/lib/toast-inset).
      className="pointer-events-none fixed bottom-6 right-[calc(var(--toast-inset-right,0px)+1.5rem)] z-toast w-[310px] max-w-[calc(100vw-3rem)] transition-[right] duration-base ease-out focus-visible:outline-none motion-reduce:transition-none"
    >
      {borrowScope}
      <div
        // Hover expands the stack and pauses every timer. Both handlers sit
        // above both lists rather than on each toast, so crossing between two
        // toasts does not flash a collapse.
        onMouseEnter={() => setExpanded(true)}
        onMouseLeave={() => setExpanded(false)}
        onFocus={() => setExpanded(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setExpanded(false);
        }}
      >
        {/* Always mounted, even empty: a toast is announced because it is added
            to a region the screen reader is already watching, and a region
            that mounts already holding its text is often never read. Errors
            interrupt; everything else waits its turn. Each toast is atomic, so
            an update in place re-reads that toast alone. Errors come first in
            the DOM, so Tab reaches the toasts most likely to need an action
            first; on screen both lists share one stack. */}
        <div role="alert" aria-live="assertive" aria-atomic="false">
          {list(frontFirst.filter((record) => record.tone === "error"))}
        </div>
        <div role="status" aria-live="polite" aria-atomic="false">
          {list(frontFirst.filter((record) => record.tone !== "error"))}
        </div>
      </div>
    </section>
  );
  // In canvas fullscreen nothing outside the fullscreen element paints, so the stack moves in.
  return fullscreen ? createPortal(region, fullscreen) : region;
}

/**
 * A toast whose tone flips to or from error moves to the other live region, so it remounts and
 * the control focused inside it (a run toast's "View trace") would drop focus on <body>. The
 * leaving copy notes that control as it unmounts; the new copy, mounted in the same commit,
 * focuses the control with the same name, or failing that the one in the same place.
 */
const focusHandoff = new Map<string, { name: string; index: number }>();
const FOCUSABLE = "button, a[href], input, select, textarea, [tabindex]";
const controlName = (control: Element) => control.getAttribute("aria-label") ?? control.textContent ?? "";

const RESTING: ToastGeometry = {
  translateY: 0,
  scale: 1,
  opacity: 1,
  zIndex: 1,
  height: null,
  interactive: true,
};

function ToastItem({
  record,
  geometry,
  expanded,
  paused,
  enter,
  dismissLabel,
  onHeight,
}: {
  record: ToastRecord;
  /** `null` once the toast is leaving; it keeps the last position it held. */
  geometry: ToastGeometry | null;
  expanded: boolean;
  paused: boolean;
  /** False for a toast already on screen that moved live region: it stays put. */
  enter: boolean;
  dismissLabel: string;
  onHeight: (id: string, height: number) => void;
}) {
  const [mounted, setMounted] = useState(!enter);
  const elementRef = useRef<HTMLLIElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const lastGeometryRef = useRef<ToastGeometry>(geometry ?? RESTING);
  const dragRef = useRef<{ y: number; at: number; pointerId: number } | null>(null);

  useEffect(() => {
    if (geometry) lastGeometryRef.current = geometry;
  }, [geometry]);

  useLayoutEffect(() => {
    const element = elementRef.current;
    const handoff = focusHandoff.get(record.id);
    if (element && handoff) {
      focusHandoff.delete(record.id);
      const controls = [...element.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const match = controls.find((control) => controlName(control) === handoff.name) ?? controls[handoff.index] ?? controls[0];
      (match ?? element.closest<HTMLElement>("[data-echo-toaster]"))?.focus();
    }
    return () => {
      const active = document.activeElement;
      if (!element || !active || !element.contains(active)) return;
      focusHandoff.set(record.id, { name: controlName(active), index: [...element.querySelectorAll(FOCUSABLE)].indexOf(active) });
      // Claimed in this commit by the moved copy, if there is one; a toast that just left drops it.
      queueMicrotask(() => focusHandoff.delete(record.id));
    };
  }, [record.id]);

  const geo = geometry ?? lastGeometryRef.current;
  const leaving = record.dismissed;
  const { id, duration, version } = record;

  // Off-screen on the first committed frame, then transitioned into place. The
  // modern equivalent is @starting-style; an attribute flip is used instead
  // because it is observable from a test.
  useEffect(() => {
    setMounted(true);
  }, []);

  // Report the natural height so the stack can clamp collapsed toasts to the
  // front one's height and offset expanded ones by real heights.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const report = () => onHeight(id, body.getBoundingClientRect().height);
    report();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(report);
    observer.observe(body);
    return () => observer.disconnect();
  }, [id, onHeight]);

  // A toast that changes what it says earns the full duration again.
  const remainingRef = useRef(duration ?? 0);
  useEffect(() => {
    remainingRef.current = duration ?? 0;
  }, [duration, version]);

  useEffect(() => {
    if (duration == null || leaving || paused) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => dismissToast(id), remainingRef.current);
    return () => {
      window.clearTimeout(timer);
      // Bank the time already served, so resuming does not restart the clock.
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAt));
    };
  }, [duration, leaving, paused, id, version]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => removeToast(id), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, id]);

  const onPointerDown = (event: ReactPointerEvent<HTMLLIElement>) => {
    if (!record.dismissible || leaving || event.button !== 0) return;
    // Never begin a drag on a control; the click has to reach it.
    if ((event.target as HTMLElement).closest("button, a, input, textarea, select")) return;
    const element = elementRef.current;
    if (!element) return;
    // Later touches are ignored: switching fingers mid-drag would otherwise
    // teleport the toast to the new pointer.
    if (dragRef.current) return;
    dragRef.current = { y: event.clientY, at: Date.now(), pointerId: event.pointerId };
    element.setPointerCapture?.(event.pointerId);
    element.dataset.swiping = "true";
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLLIElement>) => {
    const drag = dragRef.current;
    const element = elementRef.current;
    if (!drag || !element || event.pointerId !== drag.pointerId) return;
    const delta = event.clientY - drag.y;
    // Down tracks the pointer exactly; up is damped so it slows rather than
    // hitting an invisible wall.
    element.style.setProperty(
      "--toast-swipe",
      `${delta > 0 ? delta : delta * UPWARD_DAMPING}px`,
    );
  };

  const onPointerEnd = (event: ReactPointerEvent<HTMLLIElement>) => {
    const drag = dragRef.current;
    const element = elementRef.current;
    if (!drag || !element || event.pointerId !== drag.pointerId) return;
    dragRef.current = null;
    delete element.dataset.swiping;
    element.releasePointerCapture?.(event.pointerId);

    const delta = event.clientY - drag.y;
    const velocity = delta / Math.max(1, Date.now() - drag.at);
    if (delta > SWIPE_THRESHOLD_PX || velocity > SWIPE_VELOCITY) {
      // The leaving render writes --toast-swipe: 100%, so the exit carries on
      // in the direction the gesture was already going.
      dismissToast(id);
      return;
    }
    element.style.removeProperty("--toast-swipe");
  };

  // One action and no description fits on the title's line; more would squeeze the title.
  const inline = record.description == null && record.actions.length === 1;
  const actions =
    record.actions.length > 0 ? (
      <div data-toast-actions="" className={cn("flex shrink-0 items-center gap-1.5", !inline && "mt-2 justify-end")}>
        {record.actions.map((action) => (
          <Button
            key={action.label}
            variant={action.variant === "quiet" ? "secondary" : "primary"}
            size="sm"
            onClick={() => {
              action.onClick();
              if (!action.keepOpen) dismissToast(id);
            }}
          >
            {action.label}
          </Button>
        ))}
      </div>
    ) : null;

  const style = {
    "--toast-y": `${geo.translateY}px`,
    "--toast-scale": leaving || !mounted ? 1 : geo.scale,
    "--toast-gap-fill": `${toastGapFillHeight(expanded)}px`,
    // Only set while entering or leaving; otherwise the CSS fallback of 0px
    // applies and the drag handler is free to own this property outright.
    ...(leaving || !mounted ? { "--toast-swipe": "100%" } : null),
    opacity: leaving || !mounted ? 0 : geo.opacity,
    zIndex: geo.zIndex,
    height: geo.height != null ? `${geo.height}px` : undefined,
  } as CSSProperties;

  return (
    <li
      ref={elementRef}
      data-echo-toast=""
      data-tone={record.tone}
      data-mounted={mounted}
      data-removed={leaving}
      style={style}
      aria-atomic="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      className={cn(
        "w-full touch-none select-none overflow-hidden rounded-lg border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] shadow-elevation-2",
        geo.interactive ? "pointer-events-auto" : "pointer-events-none",
      )}
    >
      <div ref={bodyRef}>
        {record.content != null ? (
          record.content
        ) : (
          <div className={cn("flex gap-2.5 px-3", inline ? "items-center py-2" : "items-start py-2.5")}>
            <ToneIcon tone={record.tone} centered={inline} />
            <div className="min-w-0 flex-1">
              {/* The close control shares the text's row rather than taking a
                  column of its own, so the actions below run the full width
                  of the toast and sit flush with its right edge. A lone action
                  under a bare title joins that row instead of leaving one
                  short line above an otherwise empty one. */}
              <div className={cn("flex gap-2.5", inline ? "items-center" : "items-start")}>
                <div className="min-w-0 flex-1">
                  <p className="text-small font-medium text-[var(--text-primary)]">{record.title}</p>
                  {record.description != null ? (
                    <p className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
                      {record.description}
                    </p>
                  ) : null}
                </div>
                {inline ? actions : null}
                {record.dismissible ? (
                  <button
                    type="button"
                    aria-label={dismissLabel}
                    onClick={() => dismissToast(id)}
                    className={cn(
                      "-mr-0.5 flex size-5 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-muted)] opacity-60 transition-opacity duration-fast ease-out hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                      !inline && "-mt-0.5",
                    )}
                  >
                    <X className="size-3.5" strokeWidth={2.2} aria-hidden />
                  </button>
                ) : null}
              </div>
              {inline ? null : actions}
            </div>
          </div>
        )}
      </div>
    </li>
  );
}
