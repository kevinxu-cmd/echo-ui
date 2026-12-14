import { LogomarkEchoStatic } from "~/components/ui/atoms/logomark-echo";

/**
 * The Echo logo lockup, the mark and the wordmark, as it heads the sign-in
 * card. `height` sets its size in pixels.
 *
 * The dot and the wordmark take the theme's primary text color, and the arc
 * stays orange, so the logo follows dark mode without any props.
 */
export function EchoLogo({ height = 30 }: { height?: number }) {
  return (
    <span
      role="img"
      aria-label="Echo"
      style={{ height, gap: Math.round(height * 0.2) }}
      className="inline-flex shrink-0 select-none items-center text-[var(--text-primary)]"
    >
      <LogomarkEchoStatic height={height} />
      {/* The wordmark's lowercase letters stand as tall as the dot. */}
      <span aria-hidden className="font-heading font-semibold leading-none" style={{ fontSize: height * 0.74 }}>
        echo
      </span>
    </span>
  );
}
