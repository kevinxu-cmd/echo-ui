import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type DeltaDirection = "up" | "down" | "flat";

export type DeltaTone = "good" | "bad" | "neutral";

export interface DeltaPillProps {
  /** The change as short text, such as "+13%". */
  label: string;
  /** Which way the figure moved, which picks the arrow. */
  direction: DeltaDirection;
  /** Whether the change is good (green), bad (red), or neutral (gray) for this figure. */
  tone: DeltaTone;
  /** The change in full, such as "+148 vs the previous 7 days", shown as a tooltip. */
  title?: string;
  /** The change in words, such as "up 13 percent", read by assistive technology in place of the label. */
  ariaLabel?: string;
  className?: string;
}

const ICON: Record<DeltaDirection, typeof ArrowUpRight> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  flat: Minus,
};

function accentFor(tone: DeltaTone): string | null {
  if (tone === "good") return "var(--accent-green)";
  if (tone === "bad") return "var(--accent-red)";
  return null;
}

/**
 * A small pill that shows how a figure changed since the previous period, with
 * an arrow for its direction.
 *
 * Direction and tone are separate on purpose: `direction` says which way the
 * figure moved, and `tone` says whether that is good or bad for this figure.
 * More runs can be good news while more failed runs is bad news, and a shorter
 * duration is a good change that points down. `StatTile` shows one after its
 * value, through its `delta` prop.
 */
export function DeltaPill({ label, direction, tone, title, ariaLabel, className }: DeltaPillProps) {
  const Icon = ICON[direction];
  const accent = accentFor(tone);

  return (
    <Tooltip label={title}>
      <span
        aria-label={ariaLabel}
        role={ariaLabel ? "img" : undefined}
        className={cn(
          "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5",
          "text-[11px] font-medium leading-4 tabular-nums",
          className,
        )}
        style={{
          color: accent ?? "var(--text-muted)",
          backgroundColor: accent
            ? `color-mix(in srgb, ${accent} 12%, transparent)`
            : "var(--bg-tertiary)",
        }}
      >
        <Icon className="size-3 shrink-0" strokeWidth={2.5} aria-hidden />
        <span aria-hidden={ariaLabel ? true : undefined}>{label}</span>
      </span>
    </Tooltip>
  );
}
