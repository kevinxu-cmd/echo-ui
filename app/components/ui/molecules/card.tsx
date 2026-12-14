import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/utils/cn";

export const cardVariants = cva("rounded-lg border border-solid border-border-subtle bg-[var(--bg-secondary)]", {
  variants: {
    /** Inner padding: `md` (16px) by default, `sm` (12px), or `none` when the content brings its own. */
    padding: { none: "", sm: "p-3", md: "p-4" },
    /** Layering: `0` at rest in the page, `1` raised, `2` floating above it. Without it, the card is flat. */
    elevation: { 0: "shadow-elevation-0", 1: "shadow-elevation-1", 2: "shadow-elevation-2" },
  },
  defaultVariants: { padding: "md" },
});

// `title` is left out on purpose: a hover hint is a <Tooltip>, which reaches keyboard users and translates.
export type CardProps = Omit<HTMLAttributes<HTMLDivElement>, "title"> & VariantProps<typeof cardVariants>;

/**
 * A bounded surface for grouped content, at three elevations.
 *
 * Elevation is a statement about layering, not emphasis. Without `elevation`,
 * the card is flat, with a border and no shadow. `0` is a card at rest in the
 * page, `1` is a card that has been raised, such as a hovered, selected, or
 * dragged one, and `2` is a surface floating above the page. Reaching for a
 * higher elevation to make something look important is how a page ends up with
 * no depth hierarchy at all.
 *
 * `padding` is `md` (16px) by default and `sm` is 12px. Use `none` when the
 * content brings its own, as `CardRow` does: it divides a card into rows with
 * consistent padding and a rule between them.
 */
export function Card({ padding, elevation, className, ...props }: CardProps) {
  return <div className={cn(cardVariants({ padding, elevation }), className)} {...props} />;
}

/** A row inside a card, with its content spread between the two ends and a rule below every row but the last. */
export function CardRow({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-center justify-between gap-3 border-b border-solid border-border-subtle px-4 py-3 last:border-b-0", className)}
      {...props}
    />
  );
}
