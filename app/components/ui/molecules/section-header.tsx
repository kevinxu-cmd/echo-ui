import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "~/utils/cn";

type SectionHeaderProps = {
  /** The section's name. */
  title: ReactNode;
  /** Muted text after the title, in the plain style. */
  caption?: string;
  /** Controls at the end of the row, such as a period picker or a View all button. */
  trailing?: ReactNode;
  className?: string;
  /** The heading element: `h2`, the default, or `h3`. */
  headingLevel?: 2 | 3;
  /** The heading's id, so the section can name itself with `aria-labelledby`. */
  id?: string;
  /** Switches to the shelf style, with this icon before the title. */
  icon?: LucideIcon;
  /** A count in a pill after the title, in the shelf style. A string such as "24+" says the list goes on. */
  count?: ReactNode;
};

/**
 * The heading row of a section on a page, with room for controls at its end.
 *
 * It comes in two styles. With just a `title`, it is a plain heading, with an
 * optional `caption` after it and `trailing` controls at the right, as above
 * the Audit Logs dashboard. With an `icon`, it is a shelf heading: the icon,
 * the title, a `count` in a pill, and a rule that runs to `trailing`, as above
 * each shelf of cards in the libraries and the Dataroom.
 */
export function SectionHeader({
  title,
  caption,
  trailing,
  className,
  headingLevel = 2,
  id,
  icon,
  count,
}: SectionHeaderProps) {
  const Heading = headingLevel === 3 ? "h3" : "h2";

  if (icon) {
    const Icon = icon;
    return (
      <div className={cn("mb-3 flex h-7 items-center gap-2", className)}>
        <Icon className="size-4 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden />
        <Heading
          id={id}
          className="flex items-center gap-2 text-[15px] font-semibold text-[var(--text-primary)]"
        >
          <span className="truncate">{title}</span>
          {count != null ? (
            <span className="shrink-0 rounded-full bg-[var(--bg-tertiary)] px-1.5 py-px text-[11px] font-medium leading-4 text-[var(--text-secondary)] tabular-nums">
              {count}
            </span>
          ) : null}
        </Heading>
        <span aria-hidden className="ml-1 h-px min-w-0 flex-1 bg-[var(--border-subtle)]" />
        {trailing}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={typeof title === "string" ? title : undefined}
      className={cn("flex h-10 shrink-0 items-center justify-between gap-3 px-1", className)}
    >
      <div className="flex min-w-0 items-baseline gap-2">
        <Heading id={id} className="m-0 shrink-0 text-paragraph font-medium text-[var(--text-primary)]">
          {title}
        </Heading>
        {caption ? (
          <span className="min-w-0 truncate text-small text-[var(--text-muted)]">{caption}</span>
        ) : null}
      </div>
      {trailing ? <div className="flex shrink-0 items-center gap-2">{trailing}</div> : null}
    </div>
  );
}
