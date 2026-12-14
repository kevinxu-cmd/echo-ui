import { useLayoutEffect, useState, type RefObject } from "react";

export type ScrollParentRect = { left: number; width: number; bottom: number };

/**
 * Walks up from `node` to the nearest ancestor whose computed `overflow-y`
 * is `auto` or `scroll` - the element that actually clips/scrolls `node`'s
 * content. Falls back to the document root (viewport bounds) when nothing
 * scrolls, e.g. `DataTable`'s `container="card"` embedding, which the page
 * itself scrolls.
 */
function findScrollParent(node: HTMLElement): HTMLElement {
  let el = node.parentElement;
  while (el) {
    const overflowY = getComputedStyle(el).overflowY;
    if (overflowY === "auto" || overflowY === "scroll") return el;
    el = el.parentElement;
  }
  return document.documentElement;
}

/**
 * Tracks the viewport-relative rect of `anchor`'s nearest scrolling
 * ancestor - not `anchor` itself, which moves as that ancestor's content
 * scrolls. A real `overflow-auto` scroll parent's own box is stable across
 * an internal scroll (only the content inside it moves), so a
 * `ResizeObserver` on it plus a window resize listener is enough there; no
 * scroll listener is needed. The `document.documentElement` fallback is the
 * one exception - its own box *does* move with page-level (window) scroll,
 * since the page itself is what's scrolling - so that path also listens for
 * `scroll` on `window`, scoped to only when the fallback is actually in use.
 *
 * Built for `BulkBar`: a bar meant to float above a long, internally
 * scrolling list has to be positioned against that scrolling viewport's
 * edge, not against the (potentially much taller) scrolled content.
 */
export function useScrollParentRect(anchorRef: RefObject<HTMLElement | null>): ScrollParentRect | null {
  const [rect, setRect] = useState<ScrollParentRect | null>(null);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const scrollParent = findScrollParent(anchor);
    const isFallback = scrollParent === document.documentElement;

    const measure = () => {
      const r = scrollParent.getBoundingClientRect();
      setRect({ left: r.left, width: r.width, bottom: r.bottom });
    };
    measure();

    const resizeObserver = new ResizeObserver(measure);
    resizeObserver.observe(scrollParent);
    window.addEventListener("resize", measure);
    if (isFallback) window.addEventListener("scroll", measure, { passive: true });
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", measure);
      if (isFallback) window.removeEventListener("scroll", measure);
    };
    // `anchorRef` comes from `useRef` and is expected to be referentially
    // stable for the component's lifetime (the standard ref contract) - the
    // node it points to only needs reading once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return rect;
}
