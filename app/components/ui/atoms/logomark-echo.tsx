import { useId, type CSSProperties } from "react";

// The animation runs entirely on the compositor (transform and opacity) so it
// stays smooth, and the ripple origin is baked into the transform chain
// (translate, scale, translate back) rather than relying on
// `transform-box: fill-box`, so it works everywhere. It is SSR-safe (no window
// access at render), and every keyframe is scoped to a unique id so several
// instances with different props never collide.

// ── geometry (viewBox units: a 64-unit square, cropped to the mark) ────────
/** The dot: the sound's source. */
export const MARK_PATH = "M12 32a10 10 0 1 0 20 0a10 10 0 1 0 -20 0Z";

/** The arc beside the dot: its echo, with round ends. */
export const ARC_PATH =
  "M39.207 7.425A30 30 0 0 1 39.207 56.575A5.5 5.5 0 0 1 32.898 47.564A19 19 0 0 0 32.898 16.436A5.5 5.5 0 0 1 39.207 7.425Z";

export const VIEWBOX = "12 6 40 52" as const;

/** Arc's center of curvature in viewBox units, the dot's center: the point the waves emanate from. */
export const ECHO_ORIGIN: readonly [number, number] = [22, 32];

export interface LogomarkEchoProps {
  /** Rendered height in px (or any CSS length). Width is derived from the aspect ratio. Default 250. */
  height?: number | string;
  /** Fill of the dot. Default "#FFFFFF", for dark surfaces; pass "var(--text-primary)" to follow the theme. */
  markColor?: string;
  /** Fill of the arc. Default "#FF8000". */
  arcColor?: string;
  /** Fill of the rippling copies. Defaults to `arcColor`. */
  waveColor?: string;
  /** How many concentric wavefronts. Default 3. */
  waveCount?: number;
  /** Full cycle length in seconds. Default 2.16. */
  duration?: number;
  /** How far each wave expands (1 = no growth). Default 1.55. */
  maxScale?: number;
  /** Peak opacity of a wave at the start of its life (0–1). Default 0.55. */
  waveOpacity?: number;
  /** Emit a subtle scale "tick" on the base arc each time a wave launches. Default true. */
  pulse?: boolean;
  /** Freezes the animation where it is, without unmounting the mark. Default false. */
  paused?: boolean;
  /** Origin the waves expand from, in viewBox units. Default ECHO_ORIGIN. */
  origin?: readonly [number, number];
  className?: string;
  style?: CSSProperties;
  /** Accessible label; omit to render the mark as decorative (aria-hidden). */
  "aria-label"?: string;
}

/**
 * The Echo logomark, animated: copies of its orange arc ripple outward like a
 * sound pulse leaving the dot.
 *
 * `ThinkingIndicator` shows this mark at 20px while a model is working; use
 * that component for that case. For app chrome and empty states, use
 * `LogomarkEchoStatic`, the still mark, which draws in theme colors by default.
 *
 * Give the mark a `height` and let the width follow the aspect ratio. The
 * animated mark defaults to a white dot for dark surfaces, so on a
 * theme-aware surface pass `markColor="var(--text-primary)"`, as the examples
 * do.
 *
 * Give it an `aria-label` when it stands in for the product name, and leave it
 * unlabeled when it sits beside the wordmark: without a label it is hidden from
 * assistive technology. Under `prefers-reduced-motion`, the waves are hidden
 * and the arc stays still; `paused` freezes the animation in place.
 */
export default function LogomarkEcho({
  height = 250,
  markColor = "#FFFFFF",
  arcColor = "#FF8000",
  waveColor,
  waveCount = 3,
  duration = 2.16,
  maxScale = 1.55,
  waveOpacity = 0.55,
  pulse = true,
  paused = false,
  origin = ECHO_ORIGIN,
  className,
  style,
  "aria-label": ariaLabel,
}: LogomarkEchoProps) {
  // Unique, CSS-safe suffix so keyframe names never clash between instances.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const waveAnim = `echoWave-${uid}`;
  const emitAnim = `echoEmit-${uid}`;

  const waves = Math.max(1, Math.floor(waveCount));
  const [ox, oy] = origin;
  const ripple = waveColor ?? arcColor;
  const emitDuration = duration / waves; // one tick per wave launch

  // Origin-anchored scale, no transform-box dependency.
  const at = (scale: number) =>
    `translate(${ox}px, ${oy}px) scale(${scale}) translate(${-ox}px, ${-oy}px)`;

  const css = `
.echo-${uid} .wave {
  opacity: 0;
  animation: ${waveAnim} ${duration}s cubic-bezier(.25,.55,.4,1) infinite;
}
.echo-${uid} .base {
  ${pulse ? `animation: ${emitAnim} ${emitDuration}s ease-out infinite;` : ""}
}
.echo-${uid}[data-paused="true"] .wave,
.echo-${uid}[data-paused="true"] .base {
  animation-play-state: paused;
}
@keyframes ${waveAnim} {
  0%   { transform: ${at(1)};        opacity: ${waveOpacity}; }
  12%  { opacity: ${waveOpacity * 0.9}; }
  100% { transform: ${at(maxScale)}; opacity: 0; }
}
@keyframes ${emitAnim} {
  0%, 14%, 100% { transform: ${at(1)}; }
  6%            { transform: ${at(1.02)}; }
}
@media (prefers-reduced-motion: reduce) {
  .echo-${uid} .wave { display: none; }
  .echo-${uid} .base { animation: none; }
}
`;

  const decorative = ariaLabel == null;

  return (
    <div
      className={`echo-${uid}${className ? ` ${className}` : ""}`}
      data-paused={paused ? "true" : "false"}
      style={style}
    >
      <style>{css}</style>
      <svg
        viewBox={VIEWBOX}
        height={height}
        style={{ height, width: "auto", overflow: "visible", display: "block" }}
        role={decorative ? undefined : "img"}
        aria-label={ariaLabel}
        aria-hidden={decorative || undefined}
      >
        {/* rippling copies sit behind the mark */}
        {Array.from({ length: waves }, (_, i) => (
          <path
            key={i}
            className="wave"
            d={ARC_PATH}
            style={{
              fill: ripple,
              animationDelay: `${Math.round((i * duration * 1000) / waves) / 1000}s`,
            }}
          />
        ))}
        {/* the solid mark, then the live arc on top. Fills go through `style`,
            not the fill presentation attribute: attributes can't carry var()
            (e.g. markColor="var(--text-primary)"), which browsers silently
            drop, falling back to black. */}
        <path className="mark" d={MARK_PATH} style={{ fill: markColor }} />
        <path className="base" d={ARC_PATH} style={{ fill: arcColor }} />
      </svg>
    </div>
  );
}

export interface LogomarkEchoStaticProps {
  /** Rendered height in px (or any CSS length). Width is derived from the aspect ratio. Default 24. */
  height?: number | string;
  /** Fill of the dot. Defaults to the theme ink, so it flips with dark mode. */
  markColor?: string;
  /** Fill of the arc. Defaults to the brand orange token. */
  arcColor?: string;
  className?: string;
  style?: CSSProperties;
  /** Accessible label; omit to render the mark as decorative (aria-hidden). */
  "aria-label"?: string;
}

/**
 * The still Echo mark, for app chrome and empty states: the same dot and arc
 * with no waves. Both fills default to theme colors, so it follows dark mode
 * without any props.
 */
export function LogomarkEchoStatic({
  height = 24,
  markColor = "var(--text-primary)",
  arcColor = "var(--accent-orange)",
  className,
  style,
  "aria-label": ariaLabel,
}: LogomarkEchoStaticProps) {
  const decorative = ariaLabel == null;
  return (
    <svg
      viewBox={VIEWBOX}
      className={className}
      style={{ height, width: "auto", display: "block", ...style }}
      role={decorative ? undefined : "img"}
      aria-label={ariaLabel}
      aria-hidden={decorative || undefined}
    >
      <path d={MARK_PATH} style={{ fill: markColor }} />
      <path d={ARC_PATH} style={{ fill: arcColor }} />
    </svg>
  );
}
