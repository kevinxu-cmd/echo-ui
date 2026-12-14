import { useEffect, useState, type HTMLAttributes } from "react";

import { cn } from "~/utils/cn";
import LogomarkEcho from "~/components/ui/atoms/logomark-echo";

export type ThinkingIndicatorProps = HTMLAttributes<HTMLSpanElement> & {
  /** What the model is doing, shown beside the mark. Default "thinking...". */
  label?: string;
  /** Freezes the mark's animation without unmounting it. Default false. */
  paused?: boolean;
  showElapsed?: boolean;
};

/**
 * The sign that a model is working: the animated Echo mark beside a short
 * label.
 *
 * Use it rather than a bare `Spinner` whenever a model is working, and set
 * `label` to what it is doing. "Searching the dataroom" is worth far more
 * than a generic label, because it tells someone whether the wait is
 * reasonable. The chat and the agent builder show it while a response is
 * being generated.
 *
 * `paused` freezes the animation in place without unmounting the indicator,
 * for a still frame such as a screenshot or a test; the product always shows
 * it animated. The indicator has the `status` role, so assistive technology
 * announces its label.
 */
export function ThinkingIndicator({
  label = "thinking...",
  paused = false,
  showElapsed = false,
  className,
  ...props
}: ThinkingIndicatorProps) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!showElapsed) return;
    const startedAt = Date.now();
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [showElapsed]);
  return (
    <span
      role="status"
      className={cn("inline-flex items-center gap-1.5 text-small text-[var(--text-secondary)]", className)}
      {...props}
    >
      <span className="flex size-5 shrink-0 items-center justify-center" aria-hidden>
        <LogomarkEcho
          height={20}
          markColor="var(--text-primary)"
          arcColor="var(--accent-orange)"
          paused={paused}
        />
      </span>
      {label}
      {showElapsed && seconds > 0 ? (
        <span className="tabular-nums text-[var(--text-muted)]">{seconds}s</span>
      ) : null}
    </span>
  );
}
