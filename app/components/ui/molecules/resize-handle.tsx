import { useEffect, useRef, useState, type PointerEvent } from "react";

import { Tooltip } from "~/components/ui/molecules/tooltip";
import { cn } from "~/utils/cn";

/** One arrow-key press on a resize handle. */
export const RESIZE_STEP_PX = 16;

type Drag = { startX: number; startWidth: number; collapsed: boolean };

/**
 * The draggable edge of a resizable panel: a `separator` the pointer drags, the
 * arrow keys nudge and a double-click snaps. Sits absolutely on the panel's
 * `edge`, so the panel must be positioned.
 *
 * The panel owns its width; this reports it. `onResize` fires on every move for
 * a live preview, `onResizeEnd` once with the width to keep (or `null` when the
 * drag was cancelled or ended collapsed).
 *
 * With `collapse`, below `min` is the collapsed state rather than a stop: one
 * drag collapses the panel as it crosses `min` and expands it again on the way
 * back out, and the arrow keys step across the same line. The panel must keep
 * this handle mounted in both states, so the drag's pointer capture survives
 * the switch.
 */
export function ResizeHandle({
  edge,
  width,
  min,
  max,
  label,
  tooltip,
  onResize,
  onResizeEnd,
  onDoubleClick,
  collapse,
  className,
}: {
  /** The panel edge the handle sits on; the left edge of a right-anchored panel grows it leftward. */
  edge: "left" | "right";
  width: number;
  min: number;
  /** `null` while unmeasured: the drag is then capped by `min` only. */
  max: number | null;
  label: string;
  tooltip?: string;
  onResize: (width: number) => void;
  onResizeEnd: (width: number | null) => void;
  onDoubleClick?: () => void;
  collapse?: { collapsed: boolean; width: number; onChange: (collapsed: boolean) => void };
  className?: string;
}) {
  const dragRef = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const sign = edge === "left" ? -1 : 1;
  const collapsed = collapse?.collapsed === true;
  const shownWidth = collapsed && collapse ? collapse.width : width;
  const clamp = (next: number) => Math.round(Math.min(Math.max(next, min), max ?? Number.POSITIVE_INFINITY));
  const rawWidthAt = (clientX: number, drag: Drag) => drag.startWidth + sign * (clientX - drag.startX);

  useEffect(() => {
    if (!dragging) return;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.removeProperty("cursor");
      document.body.style.removeProperty("user-select");
    };
  }, [dragging]);

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
    const keep = event.type === "pointerup" && !drag.collapsed;
    onResizeEnd(keep ? clamp(rawWidthAt(event.clientX, drag)) : null);
  };

  return (
    <Tooltip label={tooltip} side={edge === "left" ? "left" : "right"}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label}
        aria-valuemin={collapse ? collapse.width : min}
        aria-valuemax={max ?? undefined}
        aria-valuenow={shownWidth}
        tabIndex={0}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = { startX: event.clientX, startWidth: shownWidth, collapsed };
          setDragging(true);
          if (!collapsed) onResize(width);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag) return;
          const raw = rawWidthAt(event.clientX, drag);
          if (collapse) {
            // Tracked on the drag, not read from props: two moves can land before
            // the panel re-renders, and each crossing must be reported once.
            const below = raw < min;
            if (below !== drag.collapsed) {
              drag.collapsed = below;
              collapse.onChange(below);
            }
            if (below) return;
          }
          onResize(clamp(raw));
        }}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        // Capture can go without a pointerup (the panel turning inert mid-drag);
        // the drag must still end, or the body keeps its resize cursor.
        onLostPointerCapture={endDrag}
        onDoubleClick={onDoubleClick}
        onKeyDown={(event) => {
          const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          if (direction === 0) return;
          event.preventDefault();
          const grows = sign * direction > 0;
          if (collapse && collapsed) {
            if (grows) collapse.onChange(false);
            return;
          }
          const next = width + (grows ? RESIZE_STEP_PX : -RESIZE_STEP_PX);
          if (collapse && next < min) collapse.onChange(true);
          else onResizeEnd(clamp(next));
        }}
        className={cn(
          "group/resize absolute inset-y-0 z-10 w-2 cursor-col-resize touch-none select-none focus-visible:outline-none",
          edge === "left" ? "left-0" : "right-0",
          className,
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-3 w-0.5 rounded-full opacity-0 transition-[opacity,background-color] duration-base ease-out motion-reduce:transition-none",
            edge === "left" ? "left-0" : "right-0",
            "bg-[var(--border-default)] group-hover/resize:opacity-100",
            "group-focus-visible/resize:bg-[var(--accent-blue)] group-focus-visible/resize:opacity-100",
            dragging && "bg-[var(--accent-orange)] opacity-100",
          )}
        />
      </div>
    </Tooltip>
  );
}
