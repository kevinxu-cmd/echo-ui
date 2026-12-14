import { cn } from "~/utils/cn";

/**
 * The version a run executed, such as v4, shown as a small tag beside the
 * run's name at the right of a run's verdict line.
 *
 * A run is named by its number, such as Run 12, and the version it ran is a
 * fact about that run, so it reads as a tag rather than as part of the name.
 * It is smaller than a Badge on purpose: it sits in the run's 11 to 12 px
 * detail text, where a larger pill would outweigh the run's name.
 */
export function VersionTag({
  label,
  className,
}: {
  /** The version, such as "v4" or "draft". */
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md shadow-elevation-0 border border-solid border-[var(--border-subtle)] bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-[10.5px] font-semibold leading-[16px] text-[var(--text-secondary)] tabular-nums",
        className,
      )}
    >
      {label}
    </span>
  );
}
