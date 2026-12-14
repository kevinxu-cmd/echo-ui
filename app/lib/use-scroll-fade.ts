import { useCallback, useRef, useState } from "react";
import type { CSSProperties, Ref } from "react";

/**
 * Dynamic scroll-fade.
 *
 * Masks the leading/trailing edges of a scroll container so content fades out
 * at the edges instead of hard-clipping. Unlike a static mask, each edge's
 * fade ramps IN as content is hidden past it and OUT as you reach that end -
 * so the fade disappears at the very start and very end of the scroll. The
 * mask spans the cross axis, so the scrollbar fades along with the content.
 * No mask at all when the content doesn't overflow.
 *
 * Usage:
 *   const fade = useScrollFade();
 *   <div ref={fade.ref} style={fade.style} className="… overflow-y-auto">…</div>
 *
 * Pass "horizontal" for a row that scrolls sideways (a chip rail, a tab
 * strip); the fade then rides the left/right edges instead:
 *   const fade = useScrollFade<HTMLDivElement>(undefined, "horizontal");
 *
 * To compose with a ref you already keep (e.g. for scroll-to-bottom), pass it
 * in - the node is forwarded to it as well:
 *   const fade = useScrollFade(messagesScrollRef);
 *   <div ref={fade.ref} style={fade.style} …>
 */

/** Distance (px) of scroll over which an edge's fade ramps from off → full. */
const FADE_RAMP_PX = 48;

/** Which axis the container scrolls on. */
export type ScrollFadeAxis = "vertical" | "horizontal";

const HORIZONTAL_STOPS = { start: "6%", end: "94%" };

const TOP_BAND_RATIO = 0.08;
const BOTTOM_BAND_RATIO = 0.05;

const INSET_BAND_PX = 12;

export const SCROLL_FADE_INSET_ATTR = "data-scroll-fade-inset";

type Insets = { top: number; bottom: number };

const NO_INSETS: Insets = { top: 0, bottom: 0 };

function measureInsets(el: HTMLElement): Insets {
  const marked = el.querySelectorAll<HTMLElement>(`[${SCROLL_FADE_INSET_ATTR}]`);
  if (marked.length === 0) return NO_INSETS;
  const box = el.getBoundingClientRect();
  const style = getComputedStyle(el);
  const portTop = box.top + parseFloat(style.borderTopWidth || "0");
  const portBottom = box.bottom - parseFloat(style.borderBottomWidth || "0");
  let top = 0;
  let bottom = 0;
  for (const node of marked) {
    const rect = node.getBoundingClientRect();
    if (rect.height === 0) continue;
    if (node.getAttribute(SCROLL_FADE_INSET_ATTR) === "bottom") {
      if (Math.abs(rect.bottom - portBottom) <= 1) bottom = Math.max(bottom, rect.height);
    } else if (Math.abs(rect.top - portTop) <= 1) {
      top = Math.max(top, rect.height);
    }
  }
  return { top, bottom };
}

function buildScrollMask(
  height: number,
  topAlpha: number,
  bottomAlpha: number,
  insets: Insets = NO_INSETS,
): string {
  const fadeStart = Math.min(insets.top, height);
  const fadeEnd = Math.max(height - insets.bottom, fadeStart);
  const topBand = insets.top > 0 ? INSET_BAND_PX : height * TOP_BAND_RATIO;
  const bottomBand = insets.bottom > 0 ? INSET_BAND_PX : height * BOTTOM_BAND_RATIO;
  const solidStart = Math.min(fadeStart + topBand, fadeEnd);
  const solidEnd = Math.max(fadeEnd - bottomBand, solidStart);
  const px = (n: number) => `${Math.round(n * 100) / 100}px`;
  return (
    "linear-gradient(to bottom," +
    ` rgba(0,0,0,1) 0px,` +
    ` rgba(0,0,0,1) ${px(fadeStart)},` +
    ` rgba(0,0,0,${topAlpha}) ${px(fadeStart)},` +
    ` rgba(0,0,0,1) ${px(solidStart)},` +
    ` rgba(0,0,0,1) ${px(solidEnd)},` +
    ` rgba(0,0,0,${bottomAlpha}) ${px(fadeEnd)},` +
    ` rgba(0,0,0,1) ${px(fadeEnd)})`
  );
}

const buildHorizontalMask = (startAlpha: number, endAlpha: number) =>
  `linear-gradient(to right,` +
  ` rgba(0,0,0,${startAlpha}) 0%,` +
  ` rgba(0,0,0,1) ${HORIZONTAL_STOPS.start},` +
  ` rgba(0,0,0,1) ${HORIZONTAL_STOPS.end},` +
  ` rgba(0,0,0,${endAlpha}) 100%)`;

export type ScrollFade<T extends HTMLElement = HTMLElement> = {
  /** Attach to the scrollable element. Composes with `forwardedRef` if given. */
  ref: (node: T | null) => void;
  /** Spread onto the same element. `undefined` when there is nothing to fade. */
  style: CSSProperties | undefined;
};

export function useScrollFade<T extends HTMLElement = HTMLElement>(
  forwardedRef?: Ref<T | null>,
  axis: ScrollFadeAxis = "vertical",
): ScrollFade<T> {
  const [maskImage, setMaskImage] = useState<string>();
  // macOS rubber-band overscroll drags sticky parts with the content: a pinned
  // header slides out of view at the bottom bounce and the fade loses it. A
  // scroller with marked sticky parts does not bounce.
  const [pinsParts, setPinsParts] = useState(false);
  const nodeRef = useRef<T | null>(null);
  const frameRef = useRef(0);

  const recompute = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const el = nodeRef.current;
      if (!el) return;
      const horizontal = axis === "horizontal";
      const scrollSize = horizontal ? el.scrollWidth : el.scrollHeight;
      const clientSize = horizontal ? el.clientWidth : el.clientHeight;
      const offset = horizontal ? el.scrollLeft : el.scrollTop;
      const maxScroll = Math.max(0, scrollSize - clientSize);
      setPinsParts(!horizontal && el.querySelector(`[${SCROLL_FADE_INSET_ATTR}]`) != null);
      // Nothing to scroll → no fade.
      if (maxScroll <= 1) {
        setMaskImage(undefined);
        return;
      }
      const startFade = Math.min(1, Math.max(0, offset / FADE_RAMP_PX));
      const endFade = Math.min(1, Math.max(0, (maxScroll - offset) / FADE_RAMP_PX));
      setMaskImage(
        horizontal
          ? buildHorizontalMask(1 - startFade, 1 - endFade)
          : buildScrollMask(clientSize, 1 - startFade, 1 - endFade, measureInsets(el)),
      );
    });
  }, [axis]);

  const ref = useCallback(
    (node: T | null) => {
      nodeRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        (forwardedRef as { current: T | null }).current = node;
      }
      if (!node) return;

      node.addEventListener("scroll", recompute, { passive: true });
      // Container resize (viewport) + content growth (streamed messages, etc.).
      const resizeObserver = new ResizeObserver(recompute);
      resizeObserver.observe(node);
      const mutationObserver = new MutationObserver(recompute);
      mutationObserver.observe(node, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      recompute();

      // React 19 ref-cleanup: runs on unmount / ref change.
      return () => {
        cancelAnimationFrame(frameRef.current);
        node.removeEventListener("scroll", recompute);
        resizeObserver.disconnect();
        mutationObserver.disconnect();
        if (typeof forwardedRef === "function") {
          forwardedRef(null);
        } else if (forwardedRef) {
          (forwardedRef as { current: T | null }).current = null;
        }
      };
    },
    [forwardedRef, recompute],
  );

  return {
    style:
      maskImage || pinsParts
        ? {
            ...(maskImage ? { maskImage, WebkitMaskImage: maskImage } : {}),
            ...(pinsParts ? { overscrollBehaviorY: "none" as const } : {}),
          }
        : undefined,
    ref,
  };
}
