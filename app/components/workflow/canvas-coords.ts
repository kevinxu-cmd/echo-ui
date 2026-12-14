/**
 * Pure screen ⇄ world coordinate math for the workflow canvas camera
 * (`translate(pan) scale(zoom)` with `transform-origin: 0 0`). Extracted from
 * `canvas.tsx` so palette drag-and-drop and the canvas share one transform and
 * vitest can cover it directly (no DOM).
 */

export type CanvasPan = { x: number; y: number };

/** Camera state of the canvas viewport: CSS translate (px) then scale. */
export type CanvasCamera = { pan: CanvasPan; zoom: number };

export type WorldPoint = { x: number; y: number };

/**
 * Convert a client (screen) point into world/canvas coordinates.
 *
 * `viewportOrigin` is the viewport element's top-left in client coords
 * (`getBoundingClientRect()`); the inverse of the camera transform is then
 * `(viewportPoint - pan) / zoom`.
 */
export function clientPointToWorld(
  clientX: number,
  clientY: number,
  viewportOrigin: { left: number; top: number },
  camera: CanvasCamera,
): WorldPoint {
  const vx = clientX - viewportOrigin.left;
  const vy = clientY - viewportOrigin.top;
  return {
    x: (vx - camera.pan.x) / camera.zoom,
    y: (vy - camera.pan.y) / camera.zoom,
  };
}

/**
 * World point currently shown at the center of a `viewportW × viewportH`
 * viewport. `offsetX` is where the visible strip starts (see
 * `visibleViewportStrip`), so an overlay drawer on the left does not make
 * "center" mean a point hidden behind it.
 */
export function viewportCenterWorld(
  viewportW: number,
  viewportH: number,
  camera: CanvasCamera,
  offsetX = 0,
): WorldPoint {
  return clientPointToWorld(offsetX + viewportW / 2, viewportH / 2, { left: 0, top: 0 }, camera);
}

/**
 * Camera that puts `center` (world coords) at the middle of the viewport,
 * preserving zoom.
 *
 * `offsetX` is where the visible strip starts inside the viewport - pass
 * `visibleViewportStrip().offsetX` when an overlay covers the left edge, so
 * "the middle" means the middle of what the viewer can see rather than the
 * middle of a strip that starts under the palette drawer.
 */
export function cameraCenteredOn(
  center: WorldPoint,
  viewportW: number,
  viewportH: number,
  zoom: number,
  offsetX = 0,
): CanvasCamera {
  return {
    zoom,
    pan: { x: offsetX + viewportW / 2 - center.x * zoom, y: viewportH / 2 - center.y * zoom },
  };
}

/** Horizontal slice of the viewport left uncovered by the overlay drawers. */
export type ViewportStrip = {
  /** Distance from the viewport's left edge to the strip (px). */
  offsetX: number;
  /** Width of the strip (px). */
  width: number;
};

/**
 * The part of the viewport the viewer can actually see, given overlays that
 * cover its edges - the editor's right-hand drawer and the left palette drawer
 * both float above the canvas instead of taking width from it. Floating is what
 * keeps toggling either drawer from resizing the viewport and jumping the whole
 * graph sideways; the cost is that `clientWidth` no longer describes what is
 * visible, so the camera has to be told.
 *
 * Feed `width` to `cameraCenteredOn` / `fitView` in place of the raw width and
 * pass `offsetX` alongside it: together they place content in the middle of the
 * VISIBLE strip, which is what keeps a focused node from parking underneath a
 * drawer.
 *
 * Occlusion is clamped to half the viewport: on a window narrow enough for the
 * drawers to swallow most of the canvas, biasing everything into a sliver is
 * worse than tolerating some overlap. When both sides together ask for more
 * than that, they shrink proportionally so the strip keeps the same bias.
 */
export function visibleViewportStrip(
  viewportW: number,
  leftOcclusionPx = 0,
  rightOcclusionPx = 0,
): ViewportStrip {
  if (!(viewportW > 0)) return { offsetX: 0, width: viewportW };
  let left = Math.max(0, leftOcclusionPx);
  let right = Math.max(0, rightOcclusionPx);
  const budget = viewportW / 2;
  const total = left + right;
  if (total > budget) {
    const scale = budget / total;
    left *= scale;
    right *= scale;
  }
  return { offsetX: left, width: viewportW - left - right };
}

/** `visibleViewportStrip` width for the right-edge-only case (read-only graph views). */
export function visibleViewportWidth(viewportW: number, rightOcclusionPx: number): number {
  return visibleViewportStrip(viewportW, 0, rightOcclusionPx).width;
}

/**
 * Wheel-zoom tuning, shared by the editor canvas and the read-only graph view
 * so both surfaces respond identically to the same gesture.
 *
 * The factor is exponential in `deltaY` rather than a fixed step per event: a
 * Mac trackpad emits a high-frequency stream of tiny deltas, so a per-event
 * step (`deltaY < 0 ? 1.1 : 1/1.1`) turns a light two-finger swipe into dozens
 * of compounding 10% jumps and rockets through the whole zoom range. Scaling by
 * the delta also makes the gesture continuous and exactly reversible: swiping
 * back the same distance returns to the zoom you started from.
 *
 * Trackpad pinch arrives as ctrlKey+wheel carrying much smaller deltas for the
 * same intent, hence the steeper factor.
 */
export const WHEEL_ZOOM_SENSITIVITY = 0.002;
export const PINCH_ZOOM_SENSITIVITY = 0.008;

/** Multiplier to apply to the current zoom for one wheel event. */
export function wheelZoomFactor(deltaY: number, isPinch: boolean): number {
  return Math.exp(-deltaY * (isPinch ? PINCH_ZOOM_SENSITIVITY : WHEEL_ZOOM_SENSITIVITY));
}

export type FitViewNode = { x: number; y: number };

const FIT_VIEW_DEFAULT_PADDING = 80;
const FIT_VIEW_ZOOM_MIN = 0.35;
const FIT_VIEW_ZOOM_MAX = 1.75;
/** Assumed node footprint for fit bounds (nodes are centered on x/y). */
const FIT_VIEW_NODE_HALF_W = 110;
const FIT_VIEW_NODE_HALF_H = 50;

/** World-space bounding box of the graph, node footprints included. */
function graphBounds(nodes: FitViewNode[]) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x - FIT_VIEW_NODE_HALF_W);
    minY = Math.min(minY, n.y - FIT_VIEW_NODE_HALF_H);
    maxX = Math.max(maxX, n.x + FIT_VIEW_NODE_HALF_W);
    maxY = Math.max(maxY, n.y + FIT_VIEW_NODE_HALF_H);
  }
  return { minX, minY, maxX, maxY };
}

/**
 * How many nodes a camera actually puts on screen - a node counts when its
 * footprint overlaps the visible strip at all.
 *
 * Counting NODES rather than measuring the graph's bounding box is deliberate.
 * An area-based test ("what share of the graph is visible") reads as tiny
 * whenever the user is legitimately zoomed in on one corner of a large graph,
 * which would make a rescue rule yank them back out of their own zoom. Whether
 * anything is on screen is the question that actually matters.
 */
export function visibleNodeCount(
  nodes: FitViewNode[],
  camera: CanvasCamera,
  viewportW: number,
  viewportH: number,
  leftOcclusionPx = 0,
  rightOcclusionPx = 0,
): number {
  if (!(viewportW > 0) || !(viewportH > 0)) return 0;
  const strip = visibleViewportStrip(viewportW, leftOcclusionPx, rightOcclusionPx);
  const stripRight = strip.offsetX + strip.width;
  let count = 0;
  for (const n of nodes) {
    // World -> screen is `world * zoom + pan` (transform-origin: 0 0).
    const left = (n.x - FIT_VIEW_NODE_HALF_W) * camera.zoom + camera.pan.x;
    const right = (n.x + FIT_VIEW_NODE_HALF_W) * camera.zoom + camera.pan.x;
    const top = (n.y - FIT_VIEW_NODE_HALF_H) * camera.zoom + camera.pan.y;
    const bottom = (n.y + FIT_VIEW_NODE_HALF_H) * camera.zoom + camera.pan.y;
    if (right > strip.offsetX && left < stripRight && bottom > 0 && top < viewportH) count += 1;
  }
  return count;
}

/**
 * Whether a preserved camera has gone stale enough to re-frame the graph.
 *
 * This is the rescue test behind Canvas mode's auto-refocus. The canvas
 * preserves its camera across mode switches and remounts on purpose, but a
 * preserved camera goes stale whenever the ground moved under it: the viewport
 * resized while Canvas was hidden, or a reseed swapped in a version whose nodes
 * sit at entirely different world coordinates. Then the camera frames empty
 * space and the workflow is simply not on screen.
 *
 * True only when NOTHING is on screen, so a camera showing any part of the graph
 * - including a deep zoom into a single node - is always left alone.
 *
 * False for an empty graph (nothing to rescue) and false for an unmeasured
 * viewport: a hidden canvas measures 0, and re-fitting against no dimensions
 * would bake in a garbage camera.
 */
export function shouldRefitGraph(
  nodes: FitViewNode[],
  camera: CanvasCamera,
  viewportW: number,
  viewportH: number,
  leftOcclusionPx = 0,
  rightOcclusionPx = 0,
): boolean {
  if (nodes.length === 0) return false;
  if (!(viewportW > 0) || !(viewportH > 0)) return false;
  return (
    visibleNodeCount(nodes, camera, viewportW, viewportH, leftOcclusionPx, rightOcclusionPx) === 0
  );
}

/**
 * Compute a camera that fits all nodes in the viewport with padding.
 * Empty graph → centered world origin at zoom 1.
 *
 * `options.offsetX` shifts the result into a viewport strip that starts away
 * from the left edge (see `visibleViewportStrip`).
 */
export function fitView(
  nodes: FitViewNode[],
  viewportW: number,
  viewportH: number,
  options?: { padding?: number; zoomMin?: number; zoomMax?: number; offsetX?: number },
): CanvasCamera {
  const padding = options?.padding ?? FIT_VIEW_DEFAULT_PADDING;
  const zoomMin = options?.zoomMin ?? FIT_VIEW_ZOOM_MIN;
  const zoomMax = options?.zoomMax ?? FIT_VIEW_ZOOM_MAX;
  const offsetX = options?.offsetX ?? 0;

  if (nodes.length === 0 || viewportW <= 0 || viewportH <= 0) {
    return {
      zoom: 1,
      pan: {
        x: offsetX + (viewportW - 40_000) / 2,
        y: (viewportH - 40_000) / 2,
      },
    };
  }

  const { minX, minY, maxX, maxY } = graphBounds(nodes);

  const worldW = Math.max(1, maxX - minX);
  const worldH = Math.max(1, maxY - minY);
  const availW = Math.max(1, viewportW - padding * 2);
  const availH = Math.max(1, viewportH - padding * 2);
  const zoom = Math.min(zoomMax, Math.max(zoomMin, Math.min(availW / worldW, availH / worldH)));

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return {
    zoom,
    pan: {
      x: offsetX + viewportW / 2 - centerX * zoom,
      y: viewportH / 2 - centerY * zoom,
    },
  };
}
