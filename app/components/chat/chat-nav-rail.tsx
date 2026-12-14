import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  CARD_ACTIVATION_DISTANCE,
  LENGTH_RADIUS,
  MIN_GUTTER,
  MIN_TURNS,
  TICK_LENGTH_ACTIVE,
  TICK_LENGTH_REST,
  TICK_THICKNESS_REST,
  RAIL_INSET,
  cardPlacement,
  cardTop,
  findActiveIndex,
  proximityInfluence,
  railGeometry,
  scrollJumpDuration,
  scrollJumpEase,
  tickLength,
  tickThickness,
  truncateText,
  type ChatNavTurn,
} from "./chat-nav-rail-core";

/**
 * Vertical chat nav (message tick rail).
 *
 * React renders structure, classes and ARIA only. Everything that moves per
 * frame (pitch, tick length/thickness/color, card top) is written imperatively
 * as CSS custom properties by a rAF loop, so pointer movement never re-renders
 * and no rects are read inside pointermove (measured once on pointer-enter).
 */

type ChatNavRailProps = {
  turns: ChatNavTurn[];
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  className?: string;
};

/** Per-frame exponential approach factor for the proximity field and gap. */
const LERP_RATE = 0.25;
const SETTLE_EPSILON = 0.005;
const SCROLL_TARGET_OFFSET = 16;
/** scrollTop drift beyond this means the user scrolled mid-glide: yield to them. */
const SCROLL_JUMP_ABORT_PX = 2;

type RailMetrics = { gutter: number; available: number; measured: boolean };

export function ChatNavRail({ turns, scrollContainerRef, className }: ChatNavRailProps) {
  const navRef = useRef<HTMLElement | null>(null);
  const tickRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const cardRef = useRef<HTMLDivElement | null>(null);

  const [metrics, setMetrics] = useState<RailMetrics>({ gutter: 0, available: 0, measured: false });
  const [activeIndex, setActiveIndex] = useState(0);
  const [cardIndex, setCardIndex] = useState<number | null>(null);

  // Media capabilities are stable per session; defaults cover SSR and jsdom.
  const [caps] = useState(() => {
    const canQuery = typeof window !== "undefined" && typeof window.matchMedia === "function";
    return {
      hoverCapable: canQuery ? window.matchMedia("(hover: hover)").matches : true,
      reducedMotion: canQuery ? window.matchMedia("(prefers-reduced-motion: reduce)").matches : false,
    };
  });

  // Imperative animation state, owned by the rAF loop.
  const anchorTopsRef = useRef<number[]>([]);
  const navTopRef = useRef(0);
  const pointerYRef = useRef<number | null>(null);
  const hoveredRef = useRef(false);
  const influencesRef = useRef<number[]>([]);
  // Length emphasis per tick: a tighter bell than the thickness bloom, eased so
  // the hovered tick reaches full length and neighbours taper toward rest.
  const spotlightRef = useRef<number[]>([]);
  // Per-frame geometry scratch, reused each frame so the loop stays zero-alloc.
  const thicknessRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const scrollJumpRef = useRef<number | null>(null);
  const cardHeightRef = useRef(0);

  // Render-scope values mirrored into refs for the loop.
  const turnsRef = useRef(turns);
  const activeIndexRef = useRef(activeIndex);
  const cardIndexRef = useRef(cardIndex);
  const metricsRef = useRef(metrics);
  turnsRef.current = turns;
  activeIndexRef.current = activeIndex;
  cardIndexRef.current = cardIndex;
  metricsRef.current = metrics;

  const { pitch: restPitch, compressed } = railGeometry(
    turns.length,
    metrics.measured ? metrics.available : Number.POSITIVE_INFINITY,
  );
  const restPitchRef = useRef(restPitch);
  const compressedRef = useRef(compressed);
  restPitchRef.current = restPitch;
  compressedRef.current = compressed;

  const visible = turns.length >= MIN_TURNS && (!metrics.measured || metrics.gutter >= MIN_GUTTER);

  /* ------------------------------ measurement ------------------------------ */

  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    const wrapper = container?.parentElement;
    const stage = wrapper?.parentElement;
    if (!container || !wrapper || !stage) return;
    const measure = () => {
      const stageWidth = stage.clientWidth;
      const next: RailMetrics = {
        gutter: (stageWidth - wrapper.clientWidth) / 2,
        available: Math.max(wrapper.clientHeight - RAIL_INSET * 2, 0),
        measured: stageWidth > 0,
      };
      setMetrics((prev) =>
        prev.gutter === next.gutter && prev.available === next.available && prev.measured === next.measured
          ? prev
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [scrollContainerRef]);

  /* --------------------------- anchors + scroll-spy --------------------------- */

  const turnIdsKey = useMemo(() => turns.map((turn) => turn.id).join("\n"), [turns]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !visible) return;
    let frame: number | null = null;

    const updateActive = () => {
      const next = findActiveIndex(anchorTopsRef.current, container.scrollTop, container.clientHeight);
      if (next !== -1) setActiveIndex((prev) => (next === prev ? prev : next));
    };

    const anchorEls: Element[] = [];
    const measureAnchors = () => {
      const containerTop = container.getBoundingClientRect().top;
      anchorEls.length = 0;
      anchorTopsRef.current = turnsRef.current.map((turn) => {
        const el = container.querySelector(`[data-message-id="${CSS.escape(turn.id)}"]`);
        if (!el) return 0;
        anchorEls.push(el);
        return el.getBoundingClientRect().top - containerTop + container.scrollTop;
      });
      updateActive();
    };

    // Streaming grows the last anchor's box every chunk; coalesce to one
    // re-measure per animation frame instead of reading rects per callback.
    const scheduleMeasure = () => {
      if (frame != null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        measureAnchors();
      });
    };

    measureAnchors();
    const observer = new ResizeObserver(scheduleMeasure);
    for (const el of anchorEls) observer.observe(el);
    // Anchor rows alone are not enough: a growing assistant reply (streaming,
    // image loads) resizes an unobserved row and shifts every anchor below it.
    // The content wrapper's height changes with any row, so observe the
    // container's direct children too.
    for (const child of container.children) observer.observe(child);
    container.addEventListener("scroll", updateActive, { passive: true });
    return () => {
      container.removeEventListener("scroll", updateActive);
      observer.disconnect();
      if (frame != null) cancelAnimationFrame(frame);
    };
  }, [scrollContainerRef, turnIdsKey, visible]);

  /* ------------------------------ rest geometry ------------------------------ */

  const syncRestGeometry = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    nav.style.setProperty("--rail-pitch", String(restPitchRef.current));
    // Publish the rest geometry so the stylesheet's resting rules follow the
    // core constants - the single source of truth for tick sizes.
    nav.style.setProperty("--tick-len-rest", String(TICK_LENGTH_REST));
    nav.style.setProperty("--tick-len-active", String(TICK_LENGTH_ACTIVE));
    nav.style.setProperty("--tick-thick-rest", String(TICK_THICKNESS_REST));
    for (const tick of tickRefs.current) {
      if (!tick) continue;
      tick.style.removeProperty("--tick-len");
      tick.style.removeProperty("--tick-thick");
      tick.style.removeProperty("--tick-mix");
    }
  }, []);

  useLayoutEffect(() => {
    tickRefs.current.length = turns.length;
    influencesRef.current.length = turns.length;
    spotlightRef.current.length = turns.length;
    thicknessRef.current.length = turns.length;
    if (rafRef.current == null) syncRestGeometry();
  }, [turns.length, restPitch, syncRestGeometry]);

  /* ------------------------------ proximity loop ------------------------------ */

  const positionCard = useCallback((centerY: number) => {
    const card = cardRef.current;
    if (!card) return;
    const railHeight = turnsRef.current.length * restPitchRef.current;
    card.style.top = `${cardTop(
      centerY,
      cardHeightRef.current,
      railHeight,
      metricsRef.current.available,
    )}px`;
  }, []);

  const frame = useCallback(() => {
    const nav = navRef.current;
    if (!nav) {
      rafRef.current = null;
      return;
    }
    const rate = caps.reducedMotion ? 1 : LERP_RATE;
    const hovered = hoveredRef.current;
    const pointerY = pointerYRef.current;
    const restPitch = restPitchRef.current;
    const count = tickRefs.current.length;
    const activeIndex = activeIndexRef.current;

    // Buttons keep a uniform pitch; the fisheye lives entirely in the per-tick
    // thickness/length/colour written below, so the hit strip never moves.
    nav.style.setProperty("--rail-pitch", String(restPitch));

    // Nearest tick to the pointer: anchor of the bloom and target of the card.
    let nearestIndex: number | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;
    if (hovered && pointerY != null) {
      for (let i = 0; i < count; i++) {
        const distance = Math.abs(pointerY - (restPitch / 2 + i * restPitch));
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearestIndex = i;
        }
      }
    }

    // Two eased signals per tick. The bloom is the proximity bell sampled at each
    // tick's pointer distance (drives thickness, a wide soft falloff); the
    // spotlight is the tighter length bell (drives length + colour, so neighbours
    // taper back quickly and colour stays concentrated on the hovered tick).
    // Growth on enter and decay on leave share one curve. Reduced motion keeps
    // both flat (D11). The thickness bloom needs vertical room, so it is
    // suppressed on a compressed rail (the spotlight + colour still run there).
    // The pointer is kept after leave so both ease back to rest instead of
    // snapping.
    const canGrow = hovered && !caps.reducedMotion && nearestIndex != null;
    const hasRoom = !compressedRef.current;
    const influences = influencesRef.current;
    const spotlights = spotlightRef.current;
    const thickness = thicknessRef.current;

    let maxSignal = 0;
    for (let i = 0; i < count; i++) {
      // Bloom: the bell sampled at this tick's pointer distance, so ticks
      // interpolate as the cursor travels instead of snapping.
      let bloomTarget = 0;
      if (canGrow && pointerY != null) {
        bloomTarget = proximityInfluence(pointerY - (restPitch / 2 + i * restPitch));
      }
      let bloom = influences[i] ?? 0;
      bloom += (bloomTarget - bloom) * rate;
      if (Math.abs(bloom - bloomTarget) < SETTLE_EPSILON) bloom = bloomTarget;
      influences[i] = bloom;

      // Length bell, tighter than the thickness bloom: the hovered tick reaches
      // full length and neighbours taper toward rest over fewer ticks.
      let spotTarget = 0;
      if (canGrow && pointerY != null) {
        spotTarget = proximityInfluence(pointerY - (restPitch / 2 + i * restPitch), LENGTH_RADIUS);
      }
      let spot = spotlights[i] ?? 0;
      spot += (spotTarget - spot) * rate;
      if (Math.abs(spot - spotTarget) < SETTLE_EPSILON) spot = spotTarget;
      spotlights[i] = spot;

      thickness[i] = hasRoom ? tickThickness(bloom) : TICK_THICKNESS_REST;
      maxSignal = Math.max(maxSignal, bloom, spot);
    }

    for (let i = 0; i < count; i++) {
      const tick = tickRefs.current[i];
      if (!tick) continue;
      const isActive = i === activeIndex;
      tick.style.setProperty("--tick-len", String(tickLength(spotlights[i], isActive)));
      tick.style.setProperty("--tick-thick", String(thickness[i]));
      // Colour rides the tight spotlight bell, not the wide bloom, so adjacent
      // ticks pick up little colour while the hovered tick reaches secondary.
      tick.style.setProperty("--tick-mix", String(Math.max(spotlights[i], isActive ? 1 : 0)));
    }

    // Pointer-driven preview card: nearest tick within the activation band.
    if (hovered) {
      const next =
        nearestIndex != null && nearestDistance <= CARD_ACTIVATION_DISTANCE ? nearestIndex : null;
      if (next !== cardIndexRef.current) setCardIndex(next);
      if (next != null) positionCard(restPitch / 2 + next * restPitch);
    }

    const settled = !hovered && maxSignal < SETTLE_EPSILON;
    if (settled) {
      syncRestGeometry();
      delete nav.dataset.live;
      rafRef.current = null;
      return;
    }
    rafRef.current = requestAnimationFrame(frame);
  }, [caps.reducedMotion, positionCard, syncRestGeometry]);

  const startLoop = useCallback(() => {
    if (rafRef.current != null) return;
    const nav = navRef.current;
    if (nav) nav.dataset.live = "true";
    rafRef.current = requestAnimationFrame(frame);
  }, [frame]);

  useEffect(
    () => () => {
      // Null the handle too: dev Fast Refresh re-runs this cleanup on a live
      // component, and a stale non-null handle would block startLoop forever.
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      if (scrollJumpRef.current != null) cancelAnimationFrame(scrollJumpRef.current);
      scrollJumpRef.current = null;
      delete navRef.current?.dataset.live;
    },
    [],
  );

  /* ------------------------------ event handlers ------------------------------ */

  const handlePointerEnter = (event: React.PointerEvent) => {
    const nav = navRef.current;
    if (!nav) return;
    // The only rect read of the pointer session (Jhey's rule).
    navTopRef.current = nav.getBoundingClientRect().top;
    hoveredRef.current = true;
    pointerYRef.current = event.clientY - navTopRef.current;
    startLoop();
  };

  // Also bound to pointerdown: programmatic/synthetic clicks can land without
  // a preceding pointermove, and the field should track the press point.
  const handlePointerMove = (event: React.PointerEvent) => {
    pointerYRef.current = event.clientY - navTopRef.current;
  };

  const handlePointerLeave = () => {
    // Keep the last pointer position so the pinned spread eases back to rest
    // over the settle frames; hoveredRef going false is what ends the hover.
    hoveredRef.current = false;
    setCardIndex(null);
  };

  const handleTickClick = (index: number) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const top = Math.max((anchorTopsRef.current[index] ?? 0) - SCROLL_TARGET_OFFSET, 0);
    if (scrollJumpRef.current != null) cancelAnimationFrame(scrollJumpRef.current);
    scrollJumpRef.current = null;
    const from = container.scrollTop;
    const duration = caps.reducedMotion ? 0 : scrollJumpDuration(top - from);
    if (duration === 0) {
      container.scrollTo({ top });
      return;
    }
    // Native smooth scrolling cannot be tuned (Chrome stretches long jumps well
    // past 500ms), so the glide is driven by hand: capped distance-aware
    // duration, strong ease-out, and it yields the moment the user's own
    // scrolling moves the container off the glide path.
    let start: number | null = null;
    let expected = from;
    const step = (now: number) => {
      if (Math.abs(container.scrollTop - expected) > SCROLL_JUMP_ABORT_PX) {
        scrollJumpRef.current = null;
        return;
      }
      if (start == null) start = now;
      const t = Math.min((now - start) / duration, 1);
      expected = from + (top - from) * scrollJumpEase(t);
      container.scrollTop = expected;
      scrollJumpRef.current = t < 1 ? requestAnimationFrame(step) : null;
    };
    scrollJumpRef.current = requestAnimationFrame(step);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const current = tickRefs.current.findIndex((el) => el === document.activeElement);
    if (current === -1) return;
    event.preventDefault();
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const next = Math.min(Math.max(current + delta, 0), turns.length - 1);
    tickRefs.current[next]?.focus();
  };

  const handleFocus = (event: React.FocusEvent) => {
    const index = tickRefs.current.findIndex((el) => el === event.target);
    if (index !== -1) {
      setCardIndex(index);
      const pitch = restPitchRef.current;
      positionCard(pitch / 2 + index * pitch);
    }
  };

  const handleBlur = (event: React.FocusEvent) => {
    const leavingNav = !(
      event.relatedTarget instanceof Node && navRef.current?.contains(event.relatedTarget)
    );
    if (!hoveredRef.current && leavingNav) setCardIndex(null);
  };

  // Re-clamp the card once its content height is known (pre-paint).
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (cardIndex == null || !card) return;
    cardHeightRef.current = card.offsetHeight;
    const pitch = restPitchRef.current;
    positionCard(pitch / 2 + cardIndex * pitch);
  }, [cardIndex, positionCard]);

  /* ---------------------------------- render ---------------------------------- */

  const { t } = useTranslation("common");

  if (!visible) return null;

  const cardTurn = cardIndex != null ? turns[cardIndex] : null;
  const placement = cardPlacement(metrics.gutter);

  return (
    <nav
      ref={navRef}
      aria-label="Conversation"
      className={`chat-nav-rail absolute left-full top-1/2 z-10 ml-[24px] w-[32px] -translate-y-1/2 ${className ?? ""}`}
      onPointerEnter={caps.hoverCapable ? handlePointerEnter : undefined}
      onPointerMove={caps.hoverCapable ? handlePointerMove : undefined}
      onPointerDown={caps.hoverCapable ? handlePointerMove : undefined}
      onPointerLeave={caps.hoverCapable ? handlePointerLeave : undefined}
      onKeyDown={handleKeyDown}
      onFocus={handleFocus}
      onBlur={handleBlur}
    >
      {turns.map((turn, index) => (
        <button
          key={turn.id}
          ref={(el) => {
            tickRefs.current[index] = el;
          }}
          type="button"
          data-active={index === activeIndex || undefined}
          aria-current={index === activeIndex ? "true" : undefined}
          aria-label={`Jump to: ${truncateText(turn.prompt, 80)}`}
          className="chat-nav-slot relative block w-full cursor-pointer rounded-[4px] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          onClick={() => handleTickClick(index)}
        >
          <span aria-hidden className="chat-nav-tick absolute left-0 top-1/2 rounded-full" />
        </button>
      ))}
      {cardTurn ? (
        <div
          ref={cardRef}
          aria-hidden
          style={{ maxWidth: placement.maxWidth }}
          className={`chat-nav-card pointer-events-none absolute w-max rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--surface-raised)] px-[10px] py-[8px] shadow-elevation-1 ${
            placement.side === "right" ? "left-full ml-[0px]" : "right-full mr-[4px]"
          }`}
        >
          <p
            className="line-clamp-1 text-[13px] font-medium leading-[18px] text-[var(--text-primary)]"
          >
            {truncateText(cardTurn.prompt, 120)}
          </p>
          <p
            className="mt-[4px] line-clamp-1 text-[13px] leading-[18px] text-[var(--text-muted)]"
          >
            {cardTurn.replyPreview ? truncateText(cardTurn.replyPreview, 240) : t("chat.thinking", "Thinking…")}
          </p>
        </div>
      ) : null}
    </nav>
  );
}
