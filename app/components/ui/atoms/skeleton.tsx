import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef, CSSProperties } from "react";

import { cn } from "~/utils/cn";

export const skeletonVariants = cva(
  // The pulse is `motion-safe` only, so prefers-reduced-motion gets a still
  // block rather than a slower one. It is a loop, not a micro-interaction, so
  // it keeps the 2s period every hand-rolled skeleton used and borrows only
  // the house curve (`skeleton-pulse` keyframes live in app.css).
  "block shrink-0 bg-[var(--bg-tertiary)]",
  {
    variants: {
      shape: {
        line: "h-3 w-full rounded-[8px]",
        block: "h-16 w-full rounded-[8px]",
        circle: "size-8 rounded-full",
      },
      pulse: {
        true: "motion-safe:animate-[skeleton-pulse_2s_var(--ease-standard)_infinite]",
        // A ghost: previews a layout whose data will not arrive (nothing is in
        // flight), so it must not promise loading by pulsing.
        false: "opacity-70",
      },
    },
    defaultVariants: { shape: "line", pulse: true },
  },
);

export type SkeletonProps = Omit<ComponentPropsWithRef<"span">, "children"> &
  VariantProps<typeof skeletonVariants> & {
    /** CSS length or px number; overrides the shape's default width. */
    width?: CSSProperties["width"];
    /** CSS length or px number; a circle given only `width` stays round. */
    height?: CSSProperties["height"];
  };

/**
 * Placeholder bone for content that is loading.
 *
 * Decorative by contract: it is always `aria-hidden`, and the region it fills
 * carries the state instead, e.g.
 * `<section aria-busy="true" aria-label="Runs">` (or `aria-busy` on the list
 * the rows will land in). Assistive tech then hears one busy region, not a
 * run of nameless shapes, and the busy flag clears when the content lands.
 */
export function Skeleton({ shape, pulse, width, height, className, style, ...props }: SkeletonProps) {
  return (
    <span
      {...props}
      aria-hidden
      className={cn(skeletonVariants({ shape, pulse }), className)}
      style={{ width, height: height ?? (shape === "circle" ? width : undefined), ...style }}
    />
  );
}
