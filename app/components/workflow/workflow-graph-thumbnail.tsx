import { useMemo } from "react";

import {
  layoutGraphThumbnail,
  type WorkflowGraphShape,
} from "~/components/workflow/workflow-graph-thumbnail-layout";
import { cn } from "~/utils/cn";

/**
 * Band height in px. Fixed so every card in a grid row is the same height
 * whatever its graph does - same reasoning as the blurb's reserved min-height.
 */
export const GRAPH_THUMBNAIL_H = 44;

/** Horizontal gap between layers, and the vertical gap between parallel nodes. */
const COL_PITCH = 34;
const ROW_PITCH = 13;
/** Inset so a node mark at the extreme never clips the viewBox. */
const PAD_X = 4;
const PAD_Y = 5;

const TRIGGER_R = 3.5;
const NODE_SIZE = 5.5;
/** Half-width used to stop edges short of the marks they connect. */
const NODE_GAP = 4;

/** Left-to-right edge between two node centres, stopped `gap` short of each mark. */
export function edgePath(x1: number, y1: number, x2: number, y2: number, gap: number = NODE_GAP): string {
  // Back-edges (only reachable from a cyclic definition) get a plain segment;
  // the bezier below assumes left-to-right.
  if (x2 <= x1) return `M${x1} ${y1}L${x2} ${y2}`;
  const startX = Math.min(x1 + gap, x2);
  const endX = Math.max(x2 - gap, startX);
  if (y1 === y2) return `M${startX} ${y1}L${endX} ${y2}`;
  const bend = (endX - startX) * 0.5;
  return `M${startX} ${y1}C${startX + bend} ${y1},${endX - bend} ${y2},${endX} ${y2}`;
}

function shapeLabel(nodeCount: number, columns: number, rows: number): string {
  const steps = `${columns} step${columns === 1 ? "" : "s"}`;
  const nodes = `${nodeCount} node${nodeCount === 1 ? "" : "s"}`;
  return rows > 1
    ? `Workflow shape: ${nodes} across ${steps}, up to ${rows} running in parallel`
    : `Workflow shape: ${nodes} across ${steps}`;
}

/**
 * A small drawing of a published workflow's shape on its Workflow Library
 * card: a round mark for the trigger, a square for each step, and lines for
 * how they connect, so you can tell at a glance a straight line of steps from
 * steps that fan out and rejoin.
 *
 * It draws the shape only, with no labels or status, left to right, with steps
 * that run at the same time stacked in one column. With no shape, such as for
 * a workflow with no active version or one too large to draw at this size, it
 * renders nothing, and the card leaves the space out.
 */
export function WorkflowGraphThumbnail({
  shape,
  className,
}: {
  /** The workflow's steps, by type, and the connections between them, as pairs of step positions. */
  shape: WorkflowGraphShape | null | undefined;
  className?: string;
}) {
  const layout = useMemo(() => layoutGraphThumbnail(shape), [shape]);
  if (layout.nodes.length === 0) return null;

  const { columns, rows } = layout;
  const contentW = (columns - 1) * COL_PITCH;
  const viewW = contentW + PAD_X * 2;
  // Clamp the vertical pitch so a tall graph stays inside the fixed band
  // instead of scaling the whole drawing down.
  const usableH = GRAPH_THUMBNAIL_H - PAD_Y * 2;
  const rowPitch = rows > 1 ? Math.min(ROW_PITCH, usableH / (rows - 1)) : 0;
  const spanY = (rows - 1) * rowPitch;

  const at = (n: { x: number; y: number }) => ({
    cx: PAD_X + n.x * contentW,
    cy: GRAPH_THUMBNAIL_H / 2 + (n.y - 0.5) * spanY,
  });
  const points = layout.nodes.map(at);

  return (
    <svg
      role="img"
      aria-label={shapeLabel(layout.nodes.length, columns, rows)}
      viewBox={`0 0 ${viewW} ${GRAPH_THUMBNAIL_H}`}
      // Left-aligned and vertically centered: the graph reads left to right, so
      // it should start at the card's text edge rather than float mid-band.
      preserveAspectRatio="xMinYMid meet"
      height={GRAPH_THUMBNAIL_H}
      className={cn(
        "w-full text-[var(--text-muted)] transition-colors duration-fast ease-out group-hover/card:text-[var(--text-secondary)] motion-reduce:transition-none",
        className,
      )}
    >
      <g stroke="currentColor" strokeOpacity={0.45} strokeWidth={1} fill="none">
        {layout.edges.map(({ from, to }) => (
          <path
            key={`${from}-${to}`}
            d={edgePath(points[from].cx, points[from].cy, points[to].cx, points[to].cy)}
            strokeLinecap="round"
          />
        ))}
      </g>
      <g fill="currentColor">
        {layout.nodes.map((node, i) =>
          node.type === "trigger" ? (
            // The entry point is the one node worth distinguishing: a round mark
            // against the square steps, so the eye finds where a run starts.
            <circle key={node.index} cx={points[i].cx} cy={points[i].cy} r={TRIGGER_R} />
          ) : (
            <rect
              key={node.index}
              x={points[i].cx - NODE_SIZE / 2}
              y={points[i].cy - NODE_SIZE / 2}
              width={NODE_SIZE}
              height={NODE_SIZE}
              rx={1.5}
              fillOpacity={0.75}
            />
          ),
        )}
      </g>
    </svg>
  );
}
