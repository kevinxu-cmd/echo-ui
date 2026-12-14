/**
 * The spotlight both first-visit prompts draw: the page dimmed everywhere but
 * one `data-tour` anchor. Shared by the page tours (`Tour`) and the Home setup
 * prompt (`HomeSetupSpotlight`), so the two cannot drift into two different
 * dims.
 *
 * The dim is visual only (`pointer-events: none`): the page stays usable.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function findTourAnchor(target: string): HTMLElement | null {
  if (typeof document === "undefined") return null;
  const el = document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
  // An anchor that is mounted but hidden (display:none, collapsed) has no box.
  if (!el || el.getClientRects().length === 0) return null;
  return el;
}

export type SpotlightRect = { rect: DOMRect; radius: string };

/** Light around an unpainted wrapper's content, and the corners that light wears. */
const WRAPPER_MARGIN = 6;
const WRAPPER_RADIUS = 12;

/**
 * The anchor's corners, except where it sits in the corner of a rounded frame
 * that clips it (a panel docked in the app window): there the frame's curve is
 * what the eye sees, and a square cutout would poke past it.
 */
function framedRadius(el: HTMLElement, box: DOMRect, own: CSSStyleDeclaration): string {
  let frame = el.parentElement;
  while (frame && frame !== document.body) {
    const s = getComputedStyle(frame);
    if (s.overflow !== "visible" && parseFloat(s.borderTopLeftRadius) > 0) break;
    frame = frame.parentElement;
  }
  const corners = [own.borderTopLeftRadius, own.borderTopRightRadius, own.borderBottomRightRadius, own.borderBottomLeftRadius];
  if (!frame || frame === document.body) return corners.join(" ");
  const f = frame.getBoundingClientRect();
  const s = getComputedStyle(frame);
  // Within the frame's border width, the anchor is at its edge.
  const at = (a: number, b: number) => Math.abs(a - b) <= parseFloat(s.borderTopWidth) + 1;
  const left = at(box.left, f.left);
  const right = at(box.right, f.right);
  const top = at(box.top, f.top);
  const bottom = at(box.bottom, f.bottom);
  return [
    top && left ? s.borderTopLeftRadius : corners[0],
    top && right ? s.borderTopRightRadius : corners[1],
    bottom && right ? s.borderBottomRightRadius : corners[2],
    bottom && left ? s.borderBottomLeftRadius : corners[3],
  ].join(" ");
}

/**
 * Follow an anchor: scroll it into view, then keep its box current through
 * scrolls, resizes and its own layout changes. Null until there is an anchor.
 */
export function useSpotlightRect(el: HTMLElement | null): SpotlightRect | null {
  const [state, setState] = useState<SpotlightRect | null>(null);

  useEffect(() => {
    setState(null);
    if (!el) return;
    // Centred rather than "nearest": a card that only just fits leaves no
    // room for the popover, and its ring would sit on the viewport edge.
    el.scrollIntoView({ block: "center", inline: "nearest" });
    const update = () => {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      // The cutout wears the anchor's own corners so the lit area is exactly
      // the component, with no band of undimmed page around it.
      const radius = style.borderRadius;
      // A wrapper with nothing painted (a padded section, a nav row) would
      // light its padding as an empty band, so it shrinks to its content box.
      // Anything with a fill or a border keeps its padding: that IS its edge.
      const painted =
        style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
        style.backgroundImage !== "none" ||
        parseFloat(style.borderTopWidth) > 0 ||
        style.boxShadow !== "none";
      if (painted) {
        setState({ rect: box, radius: framedRadius(el, box, style) });
        return;
      }
      // Cut flush to the content, the cutout's square edge ran across the
      // rounded corners of the cards, pills and buttons inside and left white
      // corners showing. A small rounded margin lets the group sit inside the
      // light instead. A painted anchor never gets one: its own edge is the frame.
      const pt = parseFloat(style.paddingTop) - WRAPPER_MARGIN;
      const pr = parseFloat(style.paddingRight) - WRAPPER_MARGIN;
      const pb = parseFloat(style.paddingBottom) - WRAPPER_MARGIN;
      const pl = parseFloat(style.paddingLeft) - WRAPPER_MARGIN;
      setState({
        rect: new DOMRect(box.left + pl, box.top + pt, box.width - pl - pr, box.height - pt - pb),
        radius: `${Math.max(parseFloat(radius) || 0, WRAPPER_RADIUS)}px`,
      });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [el]);

  return state;
}

/**
 * Dims the whole page except one rectangle, to point at a single control
 * during a first-visit tour.
 *
 * Pass the `rect` and `radius` that `useSpotlightRect` returns for the
 * element to light; the hook keeps them current while the page scrolls,
 * resizes, or reflows. The dim is visual only and takes no pointer events, so
 * the page under it stays usable. `Tour` draws one for each of its steps.
 */
export function SpotlightDim({ rect, radius }: SpotlightRect) {
  // Clipped to the viewport: an anchor taller than the screen would otherwise
  // push its cutout's rounded corners off-screen.
  const top = Math.max(0, rect.top);
  const left = Math.max(0, rect.left);
  const bottom = Math.min(window.innerHeight, rect.bottom);
  const right = Math.min(window.innerWidth, rect.right);
  return createPortal(
    <div
      aria-hidden
      className="pointer-events-none fixed z-50 motion-safe:transition-[top,left,width,height,border-radius] motion-safe:duration-base motion-safe:ease-out"
      style={{
        top,
        left,
        width: right - left,
        height: bottom - top,
        borderRadius: radius,
        // The dim alone marks the spotlight; a ring drew a second, slightly
        // different box around the component.
        // Mixed toward black because the light theme's overlay is too
        // faint to separate the lit area from the rest of the page.
        boxShadow: "0 0 0 9999px color-mix(in srgb, var(--overlay), black 8%)",
      }}
    />,
    document.body,
  );
}
