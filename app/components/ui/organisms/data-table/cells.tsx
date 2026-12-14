import type { CSSProperties, ReactNode } from "react";

import { useTimeZone } from "~/hooks/use-time-zone";
import { Badge, type BadgeProps } from "~/components/ui/atoms/badge";
import { cn } from "~/utils/cn";
import { formatEditedDate } from "~/utils/format";
import { formatCellDate } from "./cell-format";

// First-2-then-"+N" tag pills live with the library card (the grid view uses
// the same pills in its meta row); the table re-exports them so a surface
// only ever imports cell renderers from here.
export { TagsCell } from "~/components/ui/molecules/library-card";

/** The dash a cell shows when it has no value. The other cells render it for a missing value. */
export function EmptyValue() {
  return <span className="text-[var(--text-disabled)]">-</span>;
}

/** The row's identity: an avatar or kind glyph, the name in bold, and one muted line below. The only bold text in a row. */
export function IdentityCell({
  glyph,
  title,
  subtitle,
  badge,
}: {
  /** An avatar or a kind icon before the name. */
  glyph?: ReactNode;
  title: string;
  /** The muted line below the name. */
  subtitle?: string;
  /** A status that belongs to the thing rather than to a column (Marketplace "Listed"), held beside the title. */
  badge?: ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      {glyph}
      <span className="flex min-w-0 flex-col leading-[1.35]">
        {badge ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-body font-medium text-[var(--text-primary)]">{title}</span>
            <span className="shrink-0">{badge}</span>
          </span>
        ) : (
          <span className="truncate text-body font-medium text-[var(--text-primary)]">{title}</span>
        )}
        {subtitle ? <span className="truncate text-small text-[var(--text-muted)]">{subtitle}</span> : null}
      </span>
    </span>
  );
}

/** Secondary text that truncates to one line. */
export function TextCell({ children }: { children: ReactNode }) {
  return <span className="truncate text-small font-medium text-[var(--text-secondary)]">{children}</span>;
}

/** A number with thousands separators, in tabular figures so a column lines up. */
export function NumberCell({ value }: { value: number | null | undefined }) {
  if (value == null) return <EmptyValue />;
  return <span className="text-small font-medium tabular-nums text-[var(--text-secondary)]">{value.toLocaleString("en-US")}</span>;
}

/** A date and time from an ISO string, with the time muted. */
export function DateCell({ iso }: { iso: string | null | undefined }) {
  const timeZone = useTimeZone();
  if (!iso) return <EmptyValue />;
  const { date, time } = formatCellDate(iso, timeZone);
  return (
    <time dateTime={iso} className="whitespace-nowrap text-small tabular-nums text-[var(--text-secondary)]">
      {date}, <span className="text-[var(--text-muted)]">{time}</span>
    </time>
  );
}

/**
 * A date without the time, from a timestamp in milliseconds. For items that
 * change rarely, such as those in a library, where the time of day says
 * nothing.
 */
export function LibraryDateCell({ ts }: { ts: number | null | undefined }) {
  const timeZone = useTimeZone();
  if (ts == null) return <EmptyValue />;
  return (
    <time
      dateTime={new Date(ts).toISOString()}
      className="whitespace-nowrap text-small tabular-nums text-[var(--text-secondary)]"
    >
      {formatEditedDate(ts, timeZone)}
    </time>
  );
}

/** Monospaced text, for IDs and other machine values. */
export function MonoCell({ children }: { children: ReactNode }) {
  return <span className="truncate font-mono text-small tracking-mono text-[var(--text-primary)]">{children}</span>;
}

/** Inline colors for a chip whose palette is not one of the `Badge` variants (alignment states, run statuses). */
export type CellChipColors = { color: string; backgroundColor: string; borderColor: string };

export type ScoreBand = "good" | "warn" | "bad";

/** Score bands: green from 75, yellow from 60, red below. */
export function scoreBand(value: number): ScoreBand {
  if (value >= 75) return "good";
  if (value >= 60) return "warn";
  return "bad";
}

const SCORE_BAND_CLASS: Record<ScoreBand, string> = {
  good: "border-[var(--accent-green-tint)] bg-[var(--accent-green-tint)] text-[var(--accent-green)]",
  warn: "border-[var(--accent-yellow-tint)] bg-[var(--accent-yellow-tint)] text-[var(--accent-yellow)]",
  bad: "border-[var(--accent-red-tint)] bg-[var(--accent-red-tint)] text-[var(--accent-red)]",
};

/**
 * A score as a monospaced chip, colored by band: green from 75, yellow from
 * 60, and red below. Pass `colors` when the surface's scale has its own
 * palette, such as alignment states, so a score reads in that scale's colors
 * rather than as a generic band.
 */
export function ScoreCell({
  value,
  digits = 0,
  colors,
}: {
  value: number | null | undefined;
  /** Decimal places, such as 1 for alignment scores ("81.4"). */
  digits?: number;
  /** Replaces the band colors with the surface's own palette. */
  colors?: CellChipColors;
}) {
  if (value == null || !Number.isFinite(value)) return <EmptyValue />;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-[6px] border border-solid px-1.5 py-0.5 font-mono text-small font-medium tabular-nums tracking-mono",
        !colors && SCORE_BAND_CLASS[scoreBand(value)],
      )}
      style={colors}
    >
      {value.toFixed(digits)}
    </span>
  );
}

/**
 * A row's status, as a small `Badge` with a 6px dot. The dot takes the label's
 * color unless `dot` names another, so a neutral badge can still carry a state
 * color. `leading` replaces the dot, for example with a spinner.
 */
export function StatusCell({
  label,
  variant = "neutral",
  dot,
  colors,
  leading,
  role,
}: {
  label: string;
  variant?: BadgeProps["variant"];
  /** Dot color; defaults to the label color. `null` renders no dot (a pending / unknown state). */
  dot?: string | null;
  /** Full palette override for chips whose colors are not a `Badge` variant. */
  colors?: CellChipColors;
  /** Replaces the dot, for example with a spinner. */
  leading?: ReactNode;
  /** An ARIA role for the badge, such as `status` for a value that changes live. */
  role?: string;
}) {
  const style: CSSProperties | undefined = colors
    ? { color: colors.color, backgroundColor: colors.backgroundColor, borderColor: colors.borderColor }
    : undefined;
  return (
    <Badge size="sm" variant={variant} className="h-5 max-w-full shrink-0 gap-1.5 whitespace-nowrap px-2 text-[11px]" style={style} role={role}>
      {leading ??
        (dot === null ? null : (
          <span
            className="size-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: dot ?? colors?.color ?? "currentColor" }}
            aria-hidden
          />
        ))}
      <span className="truncate">{label}</span>
    </Badge>
  );
}

export type IconsCellItem = { key: string; label: string; icon: ReactNode };

/** Up to `max` overlapping 18px icons, then a +N count. Each icon carries its own label, since the art is the only cue for what a row touches. */
export function IconsCell({ items, max = 3 }: { items: IconsCellItem[]; max?: number }) {
  if (items.length === 0) return <EmptyValue />;
  const shown = items.slice(0, max);
  const hidden = items.length - shown.length;
  return (
    <span className="flex min-w-0 items-center">
      <span className="flex shrink-0 items-center">
        {shown.map((item, index) => (
          <span
            key={item.key}
            role="img"
            aria-label={item.label}
            className={cn(
              "grid size-[18px] place-items-center overflow-hidden rounded-full border border-solid border-[var(--bg-primary)] bg-[var(--bg-secondary)]",
              index > 0 && "-ml-1",
            )}
            style={{ zIndex: shown.length - index }}
          >
            {item.icon}
          </span>
        ))}
      </span>
      {hidden > 0 ? (
        <span className="ml-1 shrink-0 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">+{hidden}</span>
      ) : null}
    </span>
  );
}

/** Two-letter initials for a name, the avatar fallback in `PersonCell`. */
export function personInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]![0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]![0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** A person: their initials or a supplied avatar, their name, and an optional muted date, such as "Dana Whitfield · Jul 13". */
export function PersonCell({ name, date, avatar }: { name: string; date?: string | null; avatar?: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {avatar ?? (
        <span
          className="grid size-5 shrink-0 place-items-center rounded-full bg-[var(--bg-tertiary)] text-[9px] font-semibold uppercase leading-none tracking-body text-[var(--text-secondary)]"
          aria-hidden
        >
          {personInitials(name)}
        </span>
      )}
      <span className="truncate text-small font-medium text-[var(--text-secondary)]">
        {name}
        {date ? <span className="tabular-nums text-[var(--text-muted)]"> · {date}</span> : null}
      </span>
    </span>
  );
}
