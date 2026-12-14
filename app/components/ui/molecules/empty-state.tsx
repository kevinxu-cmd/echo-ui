import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef, ReactNode } from "react";

import { cn } from "~/utils/cn";

export const emptyStateVariants = cva("flex flex-col items-center justify-center text-center", {
  variants: {
    size: {
      // The DataTable empty body: a 40px icon disc over a 14px title and a
      // 12px description, with room above and below to read as the table's
      // content rather than a footnote.
      default: "gap-3 px-6 py-16",
      // A muted line for a small slot: a ranked list, a panel section.
      compact: "gap-2 px-3 py-5",
    },
    surface: {
      none: "",
      // Stands alone on a page, where there is no table frame to sit in.
      card: "rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]",
      dashed: "rounded-[10px] border border-dashed border-[var(--border-subtle)]",
    },
  },
  // A card is its own frame, so it drops to the 48px both standalone copies
  // (audit overview, API keys) used instead of the table body's 64px.
  compoundVariants: [{ size: "default", surface: "card", class: "py-12" }],
  defaultVariants: { size: "default", surface: "none" },
});

export type EmptyStateProps = Omit<ComponentPropsWithRef<"div">, "title"> &
  VariantProps<typeof emptyStateVariants> & {
    /** A lucide icon element; the disc sizes it. Decorative. */
    icon?: ReactNode;
    title: ReactNode;
    description?: ReactNode;
    /** Buttons or links that get the person out of the empty state. */
    actions?: ReactNode;
  };

/**
 * What a surface shows when it has nothing to show: no rows yet, or no
 * matches for the current search or filters.
 *
 * When it replaces results the person just asked for (a search, a filter),
 * pass `role="status"` so the change is announced; a first-run empty page
 * needs no role. Fill a slot with `className="h-full"` (or `flex-1`) and it
 * centres itself.
 */
export function EmptyState({
  icon,
  title,
  description,
  actions,
  size,
  surface,
  className,
  ...props
}: EmptyStateProps) {
  const compact = size === "compact";
  return (
    <div {...props} className={cn(emptyStateVariants({ size, surface }), className)}>
      {icon ? (
        compact ? (
          <span aria-hidden className="flex text-[var(--text-muted)] [&>svg]:size-4">
            {icon}
          </span>
        ) : (
          <span
            aria-hidden
            className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--bg-tertiary)] text-[var(--text-muted)] [&>svg]:size-5"
          >
            {icon}
          </span>
        )
      ) : null}
      <div className="flex flex-col items-center gap-1">
        <p
          className={
            compact
              ? "text-small text-[var(--text-muted)]"
              : "text-body font-semibold text-[var(--text-primary)]"
          }
        >
          {title}
        </p>
        {description ? (
          <p
            className={cn(
              "text-small text-pretty",
              compact ? "text-[var(--text-muted)]" : "max-w-[360px] text-[var(--text-secondary)]",
            )}
          >
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center justify-center gap-2">{actions}</div> : null}
    </div>
  );
}
