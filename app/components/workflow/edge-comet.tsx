import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/**
 * The comet a live run edge carries: a short streak with a bright head, a fading
 * tail and a soft glow, travelling source to target, then a pause. Only edges a
 * run is moving along carry one; an idle wire stays still.
 *
 * The comet keeps one length and width in screen pixels whatever the wire's
 * length and the camera's zoom, so long wires do not get long streaks and a
 * zoomed-out canvas still shows a visible one. The zoom is a CSS transform on an
 * HTML ancestor, which `vector-effect` cannot see, so the camera's zoom is passed
 * in and divided out of the dash and stroke widths. Its speed is in world units,
 * so it scales with the canvas like everything else on it: a zoom never changes a
 * running comet's cycle, which would make its head jump along the wire. The path is normalised to
 * `pathLength=1000`, which keeps the travel keyframes identical for every wire;
 * only the dash lengths (from the measured length) differ, so a wire reshaping
 * under a dragged node keeps its comet running instead of restarting it.
 */

/** Normalised length every comet path is drawn against. */
const PATH_UNITS = 1000;

const COMET_PX = 72;
const COMET_PX_PER_SECOND = 260;
const MIN_CYCLE_S = 0.9;
const MAX_CYCLE_S = 3;

/**
 * Layers from tail to head, all ending at the same point: a wide faint glow, a
 * narrower brighter body and a short solid head, which together read as one
 * streak fading backwards without an SVG gradient or blur filter.
 */
const LAYERS = [
  { share: 1, width: 7, opacity: 0.1 },
  { share: 0.85, width: 3.5, opacity: 0.25 },
  { share: 0.6, width: 2, opacity: 0.6 },
  { share: 0.3, width: 2, opacity: 1 },
] as const;

export type CometLayer = { dash: number; shift: number; width: number; opacity: number };

/**
 * Each layer's dash in path units, how far its dash is pushed back so every
 * layer's head lands on the comet's head (`shift = comet - dash`), and its
 * stroke width in world units. `pathPx` is the wire's length in world units and
 * `zoom` the camera's scale, so `pathPx * zoom` is its length on screen. The
 * cycle comes from `pathPx` alone, so zooming leaves a running comet in place.
 */
export function cometLayers(
  pathPx: number,
  zoom = 1,
): { comet: number; seconds: number; layers: CometLayer[] } {
  const screenPx = pathPx * zoom;
  // A wire shorter than the comet carries a comet half its length.
  const comet = (Math.min(COMET_PX, screenPx / 2) / screenPx) * PATH_UNITS;
  // Travel takes 70% of the cycle (see the keyframes); the rest is the pause.
  const seconds = Math.min(MAX_CYCLE_S, Math.max(MIN_CYCLE_S, pathPx / COMET_PX_PER_SECOND / 0.7));
  return {
    comet,
    seconds,
    layers: LAYERS.map(({ share, width, opacity }) => {
      const dash = comet * share;
      return { dash, shift: comet - dash, width: width / zoom, opacity };
    }),
  };
}

/** A stable 0..1 phase per wire, so neighbouring comets do not fire in step. */
export function cometPhase(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return (hash % 997) / 997;
}

/**
 * Renders nothing until the path is measured: the server, and the client's
 * first render, draw the plain wire only, so hydration always matches.
 * Colour comes from `currentColor`.
 */
export function EdgeComet({ d, id, zoom, className }: { d: string; id: string; zoom: number; className?: string }) {
  const measureRef = useRef<SVGPathElement>(null);
  const [pathPx, setPathPx] = useState<number | null>(null);

  useLayoutEffect(() => {
    const path = measureRef.current;
    // jsdom has no geometry; there the comet simply stays off.
    if (!path || typeof path.getTotalLength !== "function") return;
    const length = path.getTotalLength();
    setPathPx(length > 0 ? length : null);
  }, [d]);

  const spec = pathPx != null ? cometLayers(pathPx, zoom) : null;

  return (
    <g aria-hidden pointerEvents="none" className={className}>
      <path ref={measureRef} d={d} fill="none" stroke="none" />
      {spec
        ? spec.layers.map((layer, index) => (
            <path
              key={index}
              d={d}
              pathLength={PATH_UNITS}
              fill="none"
              stroke="currentColor"
              strokeWidth={layer.width}
              strokeOpacity={layer.opacity}
              strokeLinecap="round"
              strokeDasharray={`${layer.dash} ${PATH_UNITS * 3}`}
              className="motion-safe:animate-edge-comet motion-reduce:hidden"
              style={
                {
                  "--comet-dash": `${layer.dash}px`,
                  "--comet-shift": `${layer.shift}px`,
                  animationDuration: `${spec.seconds}s`,
                  animationDelay: `${-cometPhase(id) * spec.seconds}s`,
                } as CSSProperties
              }
            />
          ))
        : null}
    </g>
  );
}
