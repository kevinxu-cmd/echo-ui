/**
 * Pure wire-completion logic for the workflow canvas — where an in-progress
 * wire may land (drop-target hit-testing + port-side picking) and whether that
 * landing is a legal edge (self/duplicate/cycle guards). Kept free of React so
 * the vitest suite covers every connect path the pointer handlers share.
 */

import type { CanvasNodeKind, PortSide, WorkflowEdge } from "~/components/workflow/canvas-model";
import type { WireFrom } from "~/components/workflow/canvas-state";

export type { WireFrom };

/** A node's world-space footprint: center + measured node size. */
export type WireNodeRect = {
  kind: CanvasNodeKind;
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

/** Where an armed wire would complete: the hovered node + the port side to use. */
export type WireDropTarget = { kind: CanvasNodeKind; id: string; side: PortSide };

/**
 * How far outside a node a drop still counts as "on the node" (world px).
 * Ports sit half outside the shell (8px outset), so this must be at least that.
 */
export const WIRE_DROP_NODE_SLACK = 16;
/** Within this distance of a counterpart port, the drop snaps to that exact side (world px). */
export const WIRE_PORT_SNAP_RADIUS = 26;

const OUTPUT_SIDES: PortSide[] = ["right", "bottom"];
const INPUT_SIDES: PortSide[] = ["left", "top"];

export function workflowNodeKey(kind: CanvasNodeKind, id: string): string {
  return `${kind}:${id}`;
}

/** The node the wire is anchored to (its ports stay fixed while the free end follows the cursor). */
export function workflowWireSource(wire: WireFrom): { kind: CanvasNodeKind; id: string } {
  return wire.mode === "downstream"
    ? { kind: wire.fromKind, id: wire.fromId }
    : { kind: wire.toKind, id: wire.toId };
}

export function workflowPointInNodeRect(
  p: { x: number; y: number },
  rect: WireNodeRect,
  slack: number,
): boolean {
  return (
    Math.abs(p.x - rect.x) <= rect.w / 2 + slack && Math.abs(p.y - rect.y) <= rect.h / 2 + slack
  );
}

/** Adding `from → to` would create a directed cycle iff `to` can already reach `from`. */
export function workflowWouldEdgeCreateCycle(
  edges: WorkflowEdge[],
  fromKind: CanvasNodeKind,
  fromId: string,
  toKind: CanvasNodeKind,
  toId: string,
): boolean {
  const goal = workflowNodeKey(fromKind, fromId);
  const start = workflowNodeKey(toKind, toId);
  const visited = new Set<string>();
  const stack = [start];
  while (stack.length > 0) {
    const u = stack.pop()!;
    if (u === goal) return true;
    if (visited.has(u)) continue;
    visited.add(u);
    for (const e of edges) {
      if (workflowNodeKey(e.fromKind, e.fromId) !== u) continue;
      stack.push(workflowNodeKey(e.toKind, e.toId));
    }
  }
  return false;
}

/** Whether landing the wire on `node` yields a legal new edge (no self, duplicate, or cycle). */
export function workflowWireCanComplete(
  edges: WorkflowEdge[],
  wire: WireFrom,
  node: { kind: CanvasNodeKind; id: string },
): boolean {
  const src = workflowWireSource(wire);
  if (src.kind === node.kind && src.id === node.id) return false;
  const from = wire.mode === "downstream" ? src : node;
  const to = wire.mode === "downstream" ? node : src;
  if (
    edges.some(
      (e) => e.fromKind === from.kind && e.fromId === from.id && e.toKind === to.kind && e.toId === to.id,
    )
  )
    return false;
  return !workflowWouldEdgeCreateCycle(edges, from.kind, from.id, to.kind, to.id);
}

function portWorld(rect: WireNodeRect, side: PortSide): { x: number; y: number } {
  if (side === "right") return { x: rect.x + rect.w / 2, y: rect.y };
  if (side === "left") return { x: rect.x - rect.w / 2, y: rect.y };
  if (side === "bottom") return { x: rect.x, y: rect.y + rect.h / 2 };
  return { x: rect.x, y: rect.y - rect.h / 2 };
}

function nearestSide(
  sides: PortSide[],
  rect: WireNodeRect,
  to: { x: number; y: number },
): { side: PortSide; dist: number } {
  let best: { side: PortSide; dist: number } = { side: sides[0], dist: Number.POSITIVE_INFINITY };
  for (const side of sides) {
    const p = portWorld(rect, side);
    const dist = Math.hypot(p.x - to.x, p.y - to.y);
    if (dist < best.dist) best = { side, dist };
  }
  return best;
}

/**
 * The node + port side an armed wire would connect to if released at `cursor`,
 * or null when the cursor is over empty canvas / the wire's own node / a node
 * that cannot legally complete the wire.
 *
 * Side pick: a counterpart port within {@link WIRE_PORT_SNAP_RADIUS} of the
 * cursor wins (the user aimed at it); otherwise the side nearest the wire's
 * armed port, so the resulting edge routes the way auto-layout would.
 */
export function workflowWireDropTarget(
  wire: WireFrom,
  cursor: { x: number; y: number },
  nodes: WireNodeRect[],
  edges: WorkflowEdge[],
): WireDropTarget | null {
  const src = workflowWireSource(wire);
  let hit: WireNodeRect | null = null;
  let hitDist = Number.POSITIVE_INFINITY;
  for (const n of nodes) {
    if (n.kind === src.kind && n.id === src.id) continue;
    if (!workflowPointInNodeRect(cursor, n, WIRE_DROP_NODE_SLACK)) continue;
    const dist = Math.hypot(cursor.x - n.x, cursor.y - n.y);
    if (dist < hitDist) {
      hit = n;
      hitDist = dist;
    }
  }
  if (!hit) return null;
  if (!workflowWireCanComplete(edges, wire, hit)) return null;

  const counterpartSides = wire.mode === "downstream" ? INPUT_SIDES : OUTPUT_SIDES;
  const snapped = nearestSide(counterpartSides, hit, cursor);
  if (snapped.dist <= WIRE_PORT_SNAP_RADIUS) return { kind: hit.kind, id: hit.id, side: snapped.side };

  const srcRect = nodes.find((n) => n.kind === src.kind && n.id === src.id);
  const anchor = srcRect
    ? portWorld(srcRect, wire.mode === "downstream" ? wire.fromSide : wire.toSide)
    : cursor;
  return { kind: hit.kind, id: hit.id, side: nearestSide(counterpartSides, hit, anchor).side };
}

/**
 * Edges with the wire completed onto `target` — or the same array (by
 * reference) when the completion is illegal, so callers can no-op cheaply.
 */
export function workflowEdgesWithWireCompleted(
  edges: WorkflowEdge[],
  wire: WireFrom,
  target: WireDropTarget,
  newId: string,
): WorkflowEdge[] {
  if (!workflowWireCanComplete(edges, wire, target)) return edges;
  if (wire.mode === "downstream") {
    return [
      ...edges,
      {
        id: newId,
        fromKind: wire.fromKind,
        fromId: wire.fromId,
        toKind: target.kind,
        toId: target.id,
        fromSide: wire.fromSide,
        toSide: target.side,
      },
    ];
  }
  return [
    ...edges,
    {
      id: newId,
      fromKind: target.kind,
      fromId: target.id,
      toKind: wire.toKind,
      toId: wire.toId,
      fromSide: target.side,
      toSide: wire.toSide,
    },
  ];
}
