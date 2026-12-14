import { useCallback, useRef, useState } from "react";

type Rect = { x: number; y: number; w: number; h: number };

function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function useMarqueeSelect(
  scrollRef: React.RefObject<HTMLElement | null>,
  opts: {
    onSelect: (ids: string[]) => void;
    enabled?: boolean;
  },
) {
  const [marquee, setMarquee] = useState<Rect | null>(null);
  // Mirrors `marquee` so pointerup reads the final box without a state updater:
  // selecting from inside one would set the parent's state mid-render.
  const marqueeRef = useRef<Rect | null>(null);
  const dragState = useRef<{
    startX: number;
    startY: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const onSelectRef = useRef(opts.onSelect);
  onSelectRef.current = opts.onSelect;

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (opts.enabled === false) return;
      if (e.button !== 0 || e.shiftKey || e.metaKey || e.ctrlKey) return;
      const target = e.target as HTMLElement;
      if (target.closest("button:not([data-resource-id]), a, input, [data-no-marquee]")) return;

      const container = scrollRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      dragState.current = {
        startX: e.clientX - rect.left + container.scrollLeft,
        startY: e.clientY - rect.top + container.scrollTop,
        scrollLeft: container.scrollLeft,
        scrollTop: container.scrollTop,
      };
      e.preventDefault();

      const onMove = (ev: PointerEvent) => {
        const drag = dragState.current;
        if (!drag) return;

        const r = container.getBoundingClientRect();
        const curX = ev.clientX - r.left + container.scrollLeft;
        const curY = ev.clientY - r.top + container.scrollTop;

        const x = Math.min(drag.startX, curX);
        const y = Math.min(drag.startY, curY);
        const w = Math.abs(curX - drag.startX);
        const h = Math.abs(curY - drag.startY);

        if (w < 5 && h < 5) return;

        marqueeRef.current = { x, y, w, h };
        setMarquee(marqueeRef.current);
      };

      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);

        const drag = dragState.current;
        if (!drag) return;
        dragState.current = null;

        const mr = marqueeRef.current;
        marqueeRef.current = null;
        setMarquee(null);
        if (!mr || (mr.w < 5 && mr.h < 5)) return;

        const cards = container.querySelectorAll<HTMLElement>("[data-resource-id]");
        const containerRect = container.getBoundingClientRect();
        const ids: string[] = [];

        for (const card of cards) {
          const cardRect = card.getBoundingClientRect();
          const cardInContainer: Rect = {
            x: cardRect.left - containerRect.left + container.scrollLeft,
            y: cardRect.top - containerRect.top + container.scrollTop,
            w: cardRect.width,
            h: cardRect.height,
          };

          if (rectsIntersect(mr, cardInContainer)) {
            const id = card.getAttribute("data-resource-id");
            if (id) ids.push(id);
          }
        }

        if (ids.length > 0) {
          onSelectRef.current(ids);
        }
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    },
    [scrollRef, opts.enabled],
  );

  return { marquee, onPointerDown };
}
