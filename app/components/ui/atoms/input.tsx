import { forwardRef, type InputHTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/utils/cn";

export const fieldVariants = cva(
  "w-full rounded-md border border-solid bg-[var(--bg-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors duration-base ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      /** Field height: `md` (36px) by default, or `sm` (32px) for toolbars and dense forms. */
      size: { sm: "h-8 px-2.5 text-small", md: "h-9 px-3 text-body" },
      /** Shows the error border and sets `aria-invalid`. */
      invalid: { true: "border-[var(--accent-red)]", false: "border-border-default" },
    },
    defaultVariants: { size: "md", invalid: false },
  },
);

export type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "size"> &
  VariantProps<typeof fieldVariants>;

/**
 * A single-line text field, in two sizes.
 *
 * Every input needs a name a screen reader can reach: a visible `<label>`
 * where there is room for one, and an `aria-label` where there is not.
 * Placeholder text is not a label, since it disappears as soon as someone
 * types.
 *
 * Set `invalid` rather than restyling the border. It sets the error border and
 * `aria-invalid` together; pair it with a message that says how to fix the
 * value.
 *
 * `md` (36px) is the default size and `sm` (32px) suits toolbars and dense
 * forms. They match the button sizes of the same names, and `Select` and
 * `Textarea` share these field styles, so a form's controls line up.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { size, invalid, className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      aria-invalid={invalid ? true : undefined}
      className={cn(fieldVariants({ size, invalid }), className)}
      {...props}
    />
  );
});
