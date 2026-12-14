/**
 * A run drawn as its workflow: the library card's graph thumbnail (round
 * trigger, square steps, curved edges, same layering) with each node coloured
 * by what the run did there.
 *
 * Two sizes. `row` is the strip under an Action required row - shape and
 * status only. `panel` is the review panel's map: larger marks with a check or
 * a bang, a pulse on the node waiting for you, and a label on the node in
 * focus. The map is a picture (`role="img"`); the panel's step list is the
 * interactive surface, and hovering a step there highlights its node here.
 */
import { useMemo } from "react";

import {
  edgeTravelled,
  previewShape,
  type PreviewNode,
  type PreviewNodeStatus,
  type RunPreviewGraph,
} from "~/components/home/run-preview-core";
import { edgePath } from "~/components/workflow/workflow-graph-thumbnail";
import { layoutGraphThumbnail } from "~/components/workflow/workflow-graph-thumbnail-layout";
import { tr } from "~/lib/tr";
import { cn } from "~/utils/cn";

type Size = "row" | "panel";

const GEOMETRY: Record<Size, { h: number; pitch: number; maxW: number; node: number; pad: number; row: number }> = {
  row: { h: 24, pitch: 26, maxW: 200, node: 7, pad: 5, row: 9 },
  panel: { h: 92, pitch: 76, maxW: 388, node: 18, pad: 14, row: 38 },
};

/** Waiting on a file reads as a request for input, not a judgement call. */
export function waitingToken(node: Pick<PreviewNode, "type">): string {
  return node.type === "file_upload" ? "var(--accent-blue)" : "var(--accent-yellow)";
}

function fillFor(node: PreviewNode): string {
  const tokens: Record<PreviewNodeStatus, string> = {
    done: "var(--accent-green)",
    waiting: waitingToken(node),
    failed: "var(--accent-red)",
    running: "var(--accent-blue)",
    pending: "var(--bg-primary)",
    skipped: "var(--bg-tertiary)",
  };
  return tokens[node.status];
}

export function graphLabel(graph: RunPreviewGraph): string {
  const done = graph.nodes.filter((node) => node.status === "done").length;
  const total = graph.nodes.length;
  const focus = graph.nodes.find((node) => node.status === "waiting" || node.status === "failed");
  if (!focus) return tr("home.graph.label", "{{done}} of {{total}} steps done", { done, total });
  return focus.status === "failed"
    ? tr("home.graph.labelFailed", "{{done}} of {{total}} steps done, failed at {{step}}", {
        done,
        total,
        step: focus.label,
      })
    : tr("home.graph.labelWaiting", "{{done}} of {{total}} steps done, waiting at {{step}}", {
        done,
        total,
        step: focus.label,
      });
}

export function WorkflowRunGraph({
  graph,
  size,
  highlightNodeId = null,
  focusLabel = null,
  className,
}: {
  graph: RunPreviewGraph;
  size: Size;
  /** Panel only: the node a hovered step points at. */
  highlightNodeId?: string | null;
  /** Panel only: the pill under the node in focus ("Waiting on you"). */
  focusLabel?: string | null;
  className?: string;
}) {
  const g = GEOMETRY[size];
  const layout = useMemo(() => layoutGraphThumbnail(previewShape(graph)), [graph]);
  if (layout.nodes.length === 0) return null;

  const { columns, rows } = layout;
  const pitch = columns > 1 ? Math.min(g.pitch, (g.maxW - g.pad * 2) / (columns - 1)) : 0;
  const viewW = (columns - 1) * pitch + g.pad * 2;
  const rowPitch = rows > 1 ? Math.min(g.row, (g.h - g.pad * 2) / (rows - 1)) : 0;
  const spanY = (rows - 1) * rowPitch;
  const points = layout.nodes.map((n) => ({
    cx: g.pad + n.x * (viewW - g.pad * 2),
    cy: g.h / 2 + (n.y - 0.5) * spanY,
  }));
  const big = size === "panel";
  const half = g.node / 2;
  const gap = half + (big ? 3 : 2);
  const focusIndex = graph.nodes.findIndex((n) => n.status === "waiting" || n.status === "failed");
  const labelIndex = highlightNodeId
    ? graph.nodes.findIndex((n) => n.id === highlightNodeId)
    : focusLabel
      ? focusIndex
      : -1;
  const labelNode = labelIndex >= 0 ? graph.nodes[labelIndex] : null;
  const labelPoint = labelIndex >= 0 ? points[labelIndex] : null;

  return (
    // Capped at its natural width so the label's percentages land on the drawing.
    <div className={cn("relative w-full", className)} style={{ maxWidth: viewW }}>
      <svg
        role="img"
        aria-label={graphLabel(graph)}
        viewBox={`0 0 ${viewW} ${g.h}`}
        preserveAspectRatio="xMinYMid meet"
        className="block h-auto w-full overflow-visible"
      >
        <g fill="none" strokeLinecap="round">
          {graph.edges.map(([from, to]) => {
            const travelled = edgeTravelled(graph, from, to);
            return (
              <path
                key={`${from}-${to}`}
                d={edgePath(points[from].cx, points[from].cy, points[to].cx, points[to].cy, gap)}
                stroke={travelled ? "var(--accent-green)" : "var(--border-strong)"}
                strokeOpacity={travelled ? 0.55 : 0.4}
                strokeWidth={big ? 1.5 : 1.2}
                strokeDasharray={travelled || !big ? undefined : "3 4"}
              />
            );
          })}
        </g>
        {graph.nodes.map((node, i) => {
          const { cx, cy } = points[i];
          const fill = fillFor(node);
          const outlined = node.status === "pending" || node.status === "skipped";
          const highlighted = node.id === highlightNodeId;
          const shape =
            node.type === "trigger" ? (
              <circle cx={cx} cy={cy} r={half} />
            ) : (
              <rect x={cx - half} y={cy - half} width={g.node} height={g.node} rx={big ? 5 : 1.5} />
            );
          return (
            <g key={node.id}>
              <title>{node.label}</title>
              {big && (node.status === "waiting" || node.status === "running") ? (
                <g
                  fill={fill}
                  className="motion-safe:animate-ping"
                  style={{ transformBox: "fill-box", transformOrigin: "center", opacity: 0.35 }}
                >
                  {shape}
                </g>
              ) : null}
              <g
                fill={fill}
                stroke={outlined ? "var(--border-strong)" : highlighted ? "var(--text-primary)" : "none"}
                strokeWidth={outlined ? 1.2 : 2}
                strokeOpacity={outlined ? 0.6 : 1}
              >
                {shape}
              </g>
              {big && node.status === "done" ? (
                <path
                  d={`M${cx - 4} ${cy}l2.8 2.8 5.2 -5.6`}
                  fill="none"
                  stroke="var(--text-inverse)"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}
              {big && node.status === "failed" ? (
                <path
                  d={`M${cx} ${cy - 4.5}v5M${cx} ${cy + 3.6}v0.2`}
                  stroke="var(--text-inverse)"
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      {big && labelNode && labelPoint ? (
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute whitespace-nowrap rounded-full px-[7px] py-[2px] text-[11px] font-medium leading-[1.3]",
            highlightNodeId
              ? "bg-[var(--bg-inverse)] text-[var(--text-inverse)]"
              : labelNode.status === "failed"
                ? "bg-[var(--accent-red-tint)] text-[var(--text-primary)]"
                : labelNode.type === "file_upload"
                  ? "bg-[var(--accent-blue-tint)] text-[var(--text-primary)]"
                  : "bg-[var(--accent-yellow-tint)] text-[var(--accent-dark-yellow)]",
          )}
          style={{
            left: `${(labelPoint.cx / viewW) * 100}%`,
            // Below the node unless it sits in the lower half, then above it.
            top: labelPoint.cy > g.h / 2 ? undefined : `calc(${(labelPoint.cy / g.h) * 100}% + ${half + 6}px)`,
            bottom:
              labelPoint.cy > g.h / 2 ? `calc(${((g.h - labelPoint.cy) / g.h) * 100}% + ${half + 6}px)` : undefined,
            transform: `translateX(${labelPoint.cx > viewW * 0.75 ? "-85%" : labelPoint.cx < viewW * 0.2 ? "-15%" : "-50%"})`,
          }}
        >
          {highlightNodeId ? labelNode.label : focusLabel}
        </span>
      ) : null}
    </div>
  );
}
