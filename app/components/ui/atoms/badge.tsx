import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/utils/cn";

export const badgeVariants = cva(
  "inline-flex max-w-full items-center rounded-md border border-solid font-medium leading-none tracking-body shadow-elevation-0",
  {
    variants: {
      /** What the state means: `success`, `danger`, `warning` (needs a person), `info` (a neutral lifecycle state), or `neutral`, the default. */
      variant: {
        neutral: "border-[var(--border-subtle)] bg-[var(--bg-primary)] text-[var(--text-primary)]",
        success: "border-transparent bg-[var(--accent-green-tint)] text-[var(--accent-green)]",
        /*
          The one variant whose accent cannot carry its own label. Measured
          WCAG: --accent-orange (#ff8000) on --accent-orange-tint is 2.30:1 in
          light mode, well under the 4.5:1 AA floor for text at this size, and
          orange is the one accent with nowhere left to go - it is already at
          full saturation and near-white tint. --text-primary on the same tint
          measures 17.49:1 light and 14.21:1 dark, so the tint keeps carrying
          the signal and the ink carries the words. Fixed here rather than at
          the two call sites because both of them - the step checkpoint chip
          and the rail's Update available - fail identically, and a third
          would inherit the defect from a variant that looks sanctioned.
        */
        warning: "border-transparent bg-[var(--accent-orange-tint)] text-[var(--text-primary)]",
        info: "border-transparent bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]",
        danger: "border-transparent bg-[var(--accent-red-tint)] text-[var(--accent-red)]",
      },
      /** `md`, the default, sets the label at the body size; `sm` at the small size, for dense rows. */
      size: {
        sm: "gap-1 px-[8px] py-[4px] text-small",
        md: "gap-1.5 px-[8px] py-[4px] text-body",
      },
    },
    defaultVariants: { variant: "neutral", size: "md" },
  },
);

// `title` is left out on purpose: a hover hint is a <Tooltip>, which reaches keyboard users and translates.
export type BadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "title"> & VariantProps<typeof badgeVariants>;

/**
 * A small label that shows the state of something, such as ready, draft, or
 * failed.
 *
 * Badges carry state, not emphasis. Pick the variant by what the state means
 * and let the color follow: `success` for a finished or healthy thing,
 * `danger` for a failure, `warning` for something that needs a person, `info`
 * for a neutral lifecycle state such as a draft, and `neutral` for anything
 * else.
 *
 * `warning` is the one variant whose text is not its accent color. Orange text
 * on its own tint falls well short of the 4.5:1 contrast minimum at this size,
 * so the tint carries the signal and the primary text color carries the words.
 *
 * `md` is the default size. Use `sm` in dense rows and beside small text.
 */
export function Badge({ variant, size, className, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant, size }), className)} {...props} />;
}
