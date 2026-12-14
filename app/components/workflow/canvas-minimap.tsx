/**
 * Bottom-right SVG minimap for the workflow canvas — scaled node rects +
 * viewport indicator. Click/drag pans the main camera.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type { CanvasCamera } from "~/components/workflow/canvas-coords";
import type {
  CanvasAgent,
  CanvasFileUpload,
  CanvasHuman,
  CanvasTrigger,
} from "~/components/workflow/canvas-model";
import { CANVAS_WORLD_PX } from "~/components/workflow/canvas-model";

const MINIMAP_W = 180;
const MINIMAP_H = 120;
/** Keep in sync with half of `WORKFLOW_NODE_W` / `_H` in canvas.tsx. */
const NODE_HALF_W = 110;
const NODE_HALF_H = 50;
/** Single fill for all node kinds — kind is readable on the main canvas. */
const NODE_FILL = "var(--text-disabled)";

type MinimapNode = {
  id: string;
  x: number;
  y: number;
  kind: "trigger" | "agent" | "human" | "file_upload";
};

export function WorkflowCanvasMinimap({
  triggers,
  agents,
  humans,
  fileUploads,
  camera,
  viewportSize,
  unreachableAgentIds,
  unreachableHumanIds,
  unreachableFileUploadIds,
  onPanChange,
  className,
}: {
  triggers: CanvasTrigger[];
  agents: CanvasAgent[];
  humans: CanvasHuman[];
  fileUploads: CanvasFileUpload[];
  camera: CanvasCamera;
  viewportSize: { w: number; h: number };
  unreachableAgentIds?: ReadonlySet<string>;
  unreachableHumanIds?: ReadonlySet<string>;
  unreachableFileUploadIds?: ReadonlySet<string>;
  onPanChange: (pan: { x: number; y: number }) => void;
  /** Optional positioning classes from the host (inspector-aware inset). */
  className?: string;
}) {
  const { t } = useTranslation("common");
  const svgRef = useRef<SVGSVGElement>(null);

  const nodes: MinimapNode[] = useMemo(
    () => [
      ...triggers.map((t) => ({ id: t.id, x: t.x, y: t.y, kind: "trigger" as const })),
      ...agents.map((a) => ({ id: a.id, x: a.x, y: a.y, kind: "agent" as const })),
      ...humans.map((h) => ({ id: h.id, x: h.x, y: h.y, kind: "human" as const })),
      ...fileUploads.map((f) => ({ id: f.id, x: f.x, y: f.y, kind: "file_upload" as const })),
    ],
    [triggers, agents, humans, fileUploads],
  );

  // The part of the world the canvas shows. The minimap frames it together with the nodes, so the
  // viewport rectangle never runs off the minimap when the graph is smaller than the screen.
  const viewWorldX = -camera.pan.x / camera.zoom;
  const viewWorldY = -camera.pan.y / camera.zoom;
  const viewWorldW = viewportSize.w / camera.zoom;
  const viewWorldH = viewportSize.h / camera.zoom;

  const liveBounds = useMemo(() => {
    let minX: number;
    let minY: number;
    let maxX: number;
    let maxY: number;
    if (nodes.length === 0) {
      // Empty canvas — show a window around world center so the viewport rect is meaningful.
      const cx = CANVAS_WORLD_PX / 2;
      const cy = CANVAS_WORLD_PX / 2;
      minX = cx - 1200;
      minY = cy - 900;
      maxX = cx + 1200;
      maxY = cy + 900;
    } else {
      minX = Infinity;
      minY = Infinity;
      maxX = -Infinity;
      maxY = -Infinity;
      for (const n of nodes) {
        minX = Math.min(minX, n.x - NODE_HALF_W);
        minY = Math.min(minY, n.y - NODE_HALF_H);
        maxX = Math.max(maxX, n.x + NODE_HALF_W);
        maxY = Math.max(maxY, n.y + NODE_HALF_H);
      }
      const pad = 200;
      minX = Math.max(0, minX - pad);
      minY = Math.max(0, minY - pad);
      maxX = Math.min(CANVAS_WORLD_PX, maxX + pad);
      maxY = Math.min(CANVAS_WORLD_PX, maxY + pad);
    }
    if (viewWorldW > 0 && viewWorldH > 0) {
      minX = Math.min(minX, viewWorldX);
      minY = Math.min(minY, viewWorldY);
      maxX = Math.max(maxX, viewWorldX + viewWorldW);
      maxY = Math.max(maxY, viewWorldY + viewWorldH);
    }
    const worldW = Math.max(1, maxX - minX);
    const worldH = Math.max(1, maxY - minY);
    const scale = Math.min(MINIMAP_W / worldW, MINIMAP_H / worldH);
    return {
      minX,
      minY,
      maxX,
      maxY,
      scale,
      offsetX: (MINIMAP_W - worldW * scale) / 2,
      offsetY: (MINIMAP_H - worldH * scale) / 2,
    };
  }, [nodes, viewWorldX, viewWorldY, viewWorldW, viewWorldH]);
  // Held still while the person drags the viewport, so the pointer keeps mapping to the same
  // world point instead of the frame rescaling under it; it re-frames on release.
  const [dragBounds, setDragBounds] = useState<typeof liveBounds | null>(null);
  const bounds = dragBounds ?? liveBounds;

  const panFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const mx = clientX - rect.left;
      const my = clientY - rect.top;
      const worldX = bounds.minX + (mx - bounds.offsetX) / bounds.scale;
      const worldY = bounds.minY + (my - bounds.offsetY) / bounds.scale;
      onPanChange({
        x: viewportSize.w / 2 - worldX * camera.zoom,
        y: viewportSize.h / 2 - worldY * camera.zoom,
      });
    },
    [bounds, camera.zoom, onPanChange, viewportSize.h, viewportSize.w],
  );

  const toMini = (wx: number, wy: number) => ({
    x: bounds.offsetX + (wx - bounds.minX) * bounds.scale,
    y: bounds.offsetY + (wy - bounds.minY) * bounds.scale,
  });

  const viewTL = toMini(viewWorldX, viewWorldY);
  const viewBR = toMini(viewWorldX + viewWorldW, viewWorldY + viewWorldH);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragBounds(liveBounds);
    panFromClient(e.clientX, e.clientY);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    panFromClient(e.clientX, e.clientY);
  };

  const isDimmed = (n: MinimapNode) =>
    (n.kind === "agent" && unreachableAgentIds?.has(n.id)) ||
    (n.kind === "human" && unreachableHumanIds?.has(n.id)) ||
    (n.kind === "file_upload" && unreachableFileUploadIds?.has(n.id));

  // Not useful at tiny scale — match the enhancement plan (collapse when ≤2 nodes).
  if (nodes.length <= 2) return null;

  return (
    <div
      className={
        className ??
        "pointer-events-auto absolute bottom-3 right-3 z-30 overflow-hidden rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)]/95 shadow-elevation-1 backdrop-blur-[2px]"
      }
      style={{ width: MINIMAP_W, height: MINIMAP_H }}
      role="img"
      aria-label={t("workflow.canvasMinimap", "Canvas minimap")}
    >
      <svg
        ref={svgRef}
        width={MINIMAP_W}
        height={MINIMAP_H}
        className="touch-none cursor-crosshair"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onLostPointerCapture={() => setDragBounds(null)}
      >
        {nodes.map((n) => {
          const tl = toMini(n.x - NODE_HALF_W * 0.35, n.y - NODE_HALF_H * 0.35);
          const br = toMini(n.x + NODE_HALF_W * 0.35, n.y + NODE_HALF_H * 0.35);
          return (
            <rect
              key={`${n.kind}-${n.id}`}
              x={tl.x}
              y={tl.y}
              width={Math.max(3, br.x - tl.x)}
              height={Math.max(2, br.y - tl.y)}
              rx={1.5}
              fill={NODE_FILL}
              opacity={isDimmed(n) ? 0.35 : 0.85}
            />
          );
        })}
        <rect
          x={viewTL.x}
          y={viewTL.y}
          width={Math.max(4, viewBR.x - viewTL.x)}
          height={Math.max(4, viewBR.y - viewTL.y)}
          fill="none"
          stroke="var(--text-primary)"
          strokeWidth={1.5}
          opacity={0.85}
        />
      </svg>
    </div>
  );
}
