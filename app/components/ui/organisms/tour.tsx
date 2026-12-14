/**
 * First-visit tour: a numbered popover that walks a new user through a page's
 * key controls, one spotlighted anchor at a time, with Skip always in reach.
 *
 * Steps and copy live in `~/lib/tours`; a page opts in by rendering
 * `<Tour id=... userId=... />` and putting `data-tour="<target>"` on the
 * controls the steps name. Nothing renders on the server - the tour only
 * starts after mount, once it knows the user has not seen it - so it can never
 * cause a hydration mismatch.
 *
 * The dim is visual only (`pointer-events: none`): the page stays usable, so a
 * user who clicks the spotlighted Upload button mid-tour simply does the thing
 * the tour was pointing at.
 *
 * A step with an `action` asks the user to do something, not just look: while
 * the page reports it not done, the primary button runs it in place of Next,
 * and the tour moves on by itself once the page reports it done. Skip and
 * Escape still close it. Such a tour is marked seen once its actions are done
 * or the user skips it, so a user who only leaves the page meets it again on
 * their next visit, and one who said no is not asked twice.
 *
 * A step that tells the user to do something (`advanceOn`) also moves on by
 * itself once they do it, exactly as if they had pressed Next: a press on a
 * control inside the spotlight, a form inside it being sent, or a value the
 * page reports through `signals` changing.
 */
import * as RadixPopover from "@radix-ui/react-popover";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import { Popover, PopoverContent } from "~/components/ui/molecules/popover";
import { SpotlightDim, findTourAnchor, useSpotlightRect } from "~/components/ui/organisms/spotlight";
import {
  TOURS,
  loadTourSeen,
  nextPresentStep,
  saveTourSeen,
  type TourActionId,
  type TourId,
  type TourSignalId,
} from "~/lib/tours";
import { cn } from "~/utils/cn";

/** Lets the page's own entrance animation settle before the dim lands. */
const START_DELAY_MS = 600;
/** Anchors inside lazily loaded panels can arrive late; give them ~5s. */
const START_RETRY_MS = 250;
const START_MAX_TRIES = 20;
/** Gap between the anchor and the popover. */
const POPOVER_OFFSET = 12;
/**
 * Doing a step moves on after this beat, not on the event itself: a menu gets
 * to close and the page to react before the spotlight jumps, and a value that
 * keeps changing (a search being typed) moves on once it settles.
 */
const ADVANCE_SETTLE_MS = 400;
/** What counts as pressing a control inside a `click` step's anchor. */
const CONTROL_SELECTOR =
  'a[href], button, input, select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="switch"], [role="checkbox"], [role="radio"]';

const isPresent = (target: string) => findTourAnchor(target) !== null;

export type TourActions = Partial<Record<TourActionId, { run: () => void; done: boolean }>>;

/** Values the page owns for `advanceOn: { signal }` steps, compared with `Object.is`. */
export type TourSignals = Partial<Record<TourSignalId, unknown>>;

/**
 * A first-visit walkthrough of a page: one step at a time, it spotlights a
 * control and explains it in a small card beside it.
 *
 * A tour's steps are defined by its `id`, and each step points at an element
 * marked with a matching `data-tour` attribute; a step whose element is not on
 * the page is skipped. A step moves on with Next, or when the person uses the
 * control it points at. Each person sees a tour once: it is remembered per
 * `userId` in the browser, and Skip ends it for good.
 */
export function Tour({
  id,
  userId,
  actions,
  signals,
}: {
  id: TourId;
  userId: string;
  /** Handlers for the tour's action steps; a step with no handler reads as a plain step. */
  actions?: TourActions;
  /** Values for the tour's signal steps; a step with no value moves on only through Next. */
  signals?: TourSignals;
}) {
  const { t } = useTranslation("common");
  const steps = TOURS[id];
  const pendingAction = (i: number) => {
    const action = steps[i].action;
    const handler = action ? actions?.[action.id] : undefined;
    return handler && !handler.done ? handler : null;
  };
  const anyPending = steps.some((_, i) => pendingAction(i) !== null);
  const [index, setIndex] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const spotlight = useSpotlightRect(anchor);
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  // Read at start without making the start effect re-run on every render.
  const anyPendingRef = useRef(anyPending);
  anyPendingRef.current = anyPending;

  useEffect(() => {
    if (loadTourSeen(id, userId)) return;
    let tries = 0;
    let timer: number;
    const tryStart = () => {
      const first = nextPresentStep(steps, 0, 1, isPresent);
      if (first !== null) {
        // Seen once shown, not once finished: following a spotlighted link
        // leaves the page mid-tour, and that should not replay it next visit.
        // A tour still waiting on an action is saved when that is done instead.
        if (!anyPendingRef.current) saveTourSeen(id, userId);
        setIndex(first);
      } else if (++tries < START_MAX_TRIES) {
        timer = window.setTimeout(tryStart, START_RETRY_MS);
      }
    };
    timer = window.setTimeout(tryStart, START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [id, userId, steps]);

  // Follow the current anchor; `useSpotlightRect` keeps the cutout on it.
  useEffect(() => {
    setAnchor(index === null ? null : findTourAnchor(steps[index].target));
  }, [index, steps]);

  const finish = useCallback(() => setIndex(null), []);
  // Skipping is an answer: remember it even while an action step is unfinished.
  const skip = useCallback(() => {
    saveTourSeen(id, userId);
    setIndex(null);
  }, [id, userId]);

  const go = useCallback(
    (direction: 1 | -1) => {
      if (index === null) return;
      const next = nextPresentStep(steps, index + direction, direction, isPresent);
      if (next !== null) setIndex(next);
      else if (direction === 1) finish();
    },
    [index, steps, finish],
  );

  // The step the user was asked to do is done: remember the tour, move on.
  const waiting = index !== null && pendingAction(index) !== null;
  const wasWaiting = useRef(false);
  useEffect(() => {
    if (index === null) return;
    if (!anyPending) saveTourSeen(id, userId);
    if (wasWaiting.current && !waiting) go(1);
    wasWaiting.current = waiting;
  }, [index, waiting, anyPending, id, userId, go]);

  // Doing what the step asks is the same as pressing Next.
  const advanceOn = index === null ? undefined : steps[index].advanceOn;
  const domEvent = advanceOn === "click" || advanceOn === "submit" ? advanceOn : null;
  const signalId = typeof advanceOn === "object" ? advanceOn.signal : null;
  const hasSignal = signalId !== null && signals !== undefined && signalId in signals;
  const signalValue = hasSignal ? signals[signalId] : undefined;
  const signalValueRef = useRef(signalValue);
  signalValueRef.current = signalValue;
  // The signal's value when the step came up; any change from it is the user acting.
  const [baseline, setBaseline] = useState<{ index: number; value: unknown } | null>(null);
  useEffect(() => {
    setBaseline(index === null ? null : { index, value: signalValueRef.current });
  }, [index]);
  const [doneIndex, setDoneIndex] = useState<number | null>(null);

  useEffect(() => {
    if (index === null || anchor === null || domEvent === null) return;
    const onEvent = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (domEvent === "click") {
        const control = target.closest(CONTROL_SELECTOR);
        if (!control || !(anchor.contains(control) || control.contains(anchor))) return;
        if (control.matches(':disabled, [aria-disabled="true"]')) return;
      } else if (!anchor.contains(target)) {
        return;
      }
      setDoneIndex(index);
    };
    // Capture, so a page handler that stops propagation cannot hide the event.
    document.addEventListener(domEvent, onEvent, true);
    return () => document.removeEventListener(domEvent, onEvent, true);
  }, [index, anchor, domEvent]);

  const signalChanged = hasSignal && baseline?.index === index && !Object.is(baseline.value, signalValue);
  const stepDone = index !== null && (doneIndex === index || signalChanged);
  useEffect(() => {
    if (!stepDone) return;
    // Re-armed by every change of the value, so it fires once that settles.
    const timer = window.setTimeout(() => {
      setDoneIndex(null);
      go(1);
    }, ADVANCE_SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [stepDone, signalValue, go]);

  if (index === null || anchor === null || spotlight === null) return null;

  // Numbered against the steps this page can actually show, so a hidden
  // control never leaves the count reading "Step 2 of 4" after "Step 1 of 3".
  const live = steps.flatMap((step, i) => (isPresent(step.target) ? [i] : []));
  const position = live.indexOf(index) + 1;
  const isLast = position === live.length;
  const step = steps[index];
  const key = `tour.${id}.${step.target}`;
  const action = waiting ? pendingAction(index) : null;
  return (
    <>
      <SpotlightDim {...spotlight} />
      <Popover open>
        <RadixPopover.Anchor virtualRef={{ current: anchor }} />
        <PopoverContent
          side={step.side ?? "bottom"}
          align="center"
          sideOffset={POPOVER_OFFSET}
          collisionPadding={16}
          aria-labelledby={titleId}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            nextRef.current?.focus();
          }}
          onEscapeKeyDown={skip}
          // A click elsewhere is the user using the page, not dismissing the tour.
          onInteractOutside={(event) => event.preventDefault()}
          className="z-[51] flex w-[320px] flex-col gap-3 p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
              {t("tour.stepOf", "Step {{current}} of {{total}}", {
                current: position,
                total: live.length,
              })}
            </span>
            <div className="flex items-center gap-1" aria-hidden>
              {/* The step you are on is ink; every other one is the quiet track. */}
              {live.map((i) => (
                <span
                  key={i}
                  className={cn(
                    "h-1 w-4 rounded-full",
                    i === index ? "bg-[var(--text-primary)]" : "bg-[var(--border-default)]",
                  )}
                />
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-body font-medium text-[var(--text-primary)]">
              {t(`${key}.title`, step.title)}
            </h2>
            <p className="text-small text-[var(--text-secondary)]">
              {t(`${key}.body`, step.body)}
            </p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button variant="secondary" size="xs" onClick={skip} className="-ml-2">
              {t("tour.skip", "Skip tour")}
            </Button>
            <div className="flex-1" />
            {position > 1 ? (
              <Button variant="outline" size="sm" onClick={() => go(-1)}>
                {t("tour.back", "Back")}
              </Button>
            ) : null}
            {action && step.action ? (
              <Button ref={nextRef} size="sm" onClick={action.run}>
                {t(`${key}.action`, step.action.label)}
              </Button>
            ) : (
              <Button ref={nextRef} size="sm" onClick={() => go(1)}>
                {isLast ? t("tour.done", "Got it") : t("tour.next", "Next")}
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
