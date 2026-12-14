import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Tracks an element's rendered width in CSS pixels via ResizeObserver so
 * SVG charts can lay out in real pixels instead of scaling a fixed viewBox
 * (audit 4.5). Returns `fallback` until the first measurement (SSR, jsdom).
 */
export function useElementWidth(ref: RefObject<HTMLElement | null>, fallback: number): number {
  const [width, setWidth] = useState(fallback);
  const watched = useRef<{ el: HTMLElement; observer: ResizeObserver } | null>(null);

  // Checked after every commit, not once on mount: the element can mount later (behind an early
  // return while a run has no steps yet) or be swapped for another, and either must be observed.
  useEffect(() => {
    const el = ref.current;
    if (watched.current?.el === el) return;
    watched.current?.observer.disconnect();
    watched.current = null;
    if (el == null || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    watched.current = { el, observer };
  });

  useEffect(
    () => () => {
      watched.current?.observer.disconnect();
      watched.current = null;
    },
    [],
  );

  return width;
}
