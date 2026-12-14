import { useEffect, useRef, useState } from "react";
import type { ComponentPropsWithoutRef, PointerEvent as ReactPointerEvent, ReactNode } from "react";

import { ScrollFade } from "~/components/scroll-fade";
import { cn } from "~/utils/cn";

/** Gap between the thumb and the area's top, bottom and outer (right) edges. */
const EDGE_INSET_PX = 2;
/** Shortest the thumb gets, so a very long panel still leaves something to grab. */
const THUMB_MIN_PX = 24;

export type OverlayScrollThumb = {
  /** Thumb length in px. */
  size: number;
  /** Distance from the area's top edge in px. */
  offset: number;
  /** Content px scrolled per px the thumb is dragged. */
  scrollPerPx: number;
};

/** Thumb geometry for a vertical scroller; null when there is nothing to scroll. */
export function overlayScrollThumb(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
): OverlayScrollThumb | null {
  const maxScroll = scrollHeight - clientHeight;
  const track = clientHeight - EDGE_INSET_PX * 2;
  if (maxScroll <= 1 || track <= 0) return null;
  const size = Math.min(track, Math.max(THUMB_MIN_PX, (clientHeight / scrollHeight) * track));
  const travel = track - size;
  const progress = Math.min(1, Math.max(0, scrollTop / maxScroll));
  return {
    size,
    offset: EDGE_INSET_PX + progress * travel,
    scrollPerPx: travel > 0 ? maxScroll / travel : 0,
  };
}

type OverlayScrollAreaProps = Omit<ComponentPropsWithoutRef<"div">, "children"> & {
  children: ReactNode;
  /** Classes for the scrolling element itself (layout of the content, padding). */
  viewportClassName?: string;
  /** Add the dynamic edge fade (`ScrollFade`) to the scrolling element. */
  fade?: boolean;
};

/**
 * A vertical scroll area whose scrollbar floats over the content instead of
 * reserving a gutter, so content keeps its full width whether or not it
 * overflows, and full-width dividers run all the way to the edge the thumb
 * sits on. The native bar is hidden; wheel, touch and keyboard scrolling are
 * untouched because the viewport is still an ordinary `overflow-y: auto` box.
 * The thumb shows on hover / focus-within like the app's native bars, and can
 * be dragged.
 *
 * The root is a `flex-1` column, so it drops into the same slot as the
 * `flex min-h-0 flex-1 flex-col overflow-y-auto` div it replaces.
 */
export function OverlayScrollArea({
  children,
  className,
  viewportClassName,
  fade = false,
  ...rest
}: OverlayScrollAreaProps) {
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerY: number; scrollTop: number; scrollPerPx: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const thumb = thumbRef.current;
    if (!viewport || !thumb) return;
    let frame = 0;
    // Written straight to the DOM: a scroll must not re-render the panel's content.
    const paint = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const geometry = overlayScrollThumb(viewport.scrollTop, viewport.scrollHeight, viewport.clientHeight);
        thumb.hidden = geometry == null;
        if (geometry == null) return;
        thumb.style.height = `${geometry.size}px`;
        thumb.style.transform = `translateY(${geometry.offset}px)`;
      });
    };
    // The viewport's own size, plus each child's, catches content growing
    // (sections expanding, a textarea dragged taller) as well as the panel resizing.
    const resize = new ResizeObserver(paint);
    const observeChildren = () => {
      resize.disconnect();
      resize.observe(viewport);
      for (const child of viewport.children) resize.observe(child);
    };
    const children = new MutationObserver(() => {
      observeChildren();
      paint();
    });
    observeChildren();
    children.observe(viewport, { childList: true });
    viewport.addEventListener("scroll", paint, { passive: true });
    paint();
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("scroll", paint);
      resize.disconnect();
      children.disconnect();
    };
  }, [viewport]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!viewport || event.button !== 0) return;
    const geometry = overlayScrollThumb(viewport.scrollTop, viewport.scrollHeight, viewport.clientHeight);
    if (geometry == null) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerY: event.clientY, scrollTop: viewport.scrollTop, scrollPerPx: geometry.scrollPerPx };
    setDragging(true);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !viewport) return;
    viewport.scrollTop = drag.scrollTop + (event.clientY - drag.pointerY) * drag.scrollPerPx;
  };
  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
  };

  const viewportClasses = cn(
    "min-h-0 flex-1 overflow-y-auto",
    // `!` because the unlayered global `* { scrollbar-width: thin }` beats utilities.
    "[scrollbar-width:none]! [&::-webkit-scrollbar]:hidden",
    viewportClassName,
  );

  return (
    <div {...rest} className={cn("group/overlay-scroll relative flex min-h-0 flex-1 flex-col", className)}>
      {fade ? (
        <ScrollFade scrollRef={setViewport} className={viewportClasses}>
          {children}
        </ScrollFade>
      ) : (
        <div ref={setViewport} className={viewportClasses}>
          {children}
        </div>
      )}
      <div
        ref={thumbRef}
        aria-hidden
        data-overlay-scroll-thumb=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        // Capture can go without a pointerup (the panel turning inert mid-drag);
        // the drag must still end, or the thumb keeps scrolling on every move.
        onLostPointerCapture={endDrag}
        className={cn(
          // A 10px hit area; the visible bar is the 6px inside it, 2px off the edge.
          "pointer-events-none absolute right-0 top-0 w-[10px] touch-none opacity-0 transition-opacity duration-base ease-out",
          "group-hover/overlay-scroll:pointer-events-auto group-hover/overlay-scroll:opacity-100",
          "group-focus-within/overlay-scroll:opacity-100",
          dragging && "pointer-events-auto opacity-100",
        )}
      >
        <div className="ml-auto mr-[2px] h-full w-[6px] rounded-full bg-[var(--border-default)]" />
      </div>
    </div>
  );
}
