import { forwardRef, type TextareaHTMLAttributes } from "react";

import { cn } from "~/utils/cn";
import { fieldVariants } from "./input";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  /** Shows the error border and sets `aria-invalid`. */
  invalid?: boolean;
};

/**
 * A multi-line text field.
 *
 * Set `rows` to the shortest height the content usually needs; the field is
 * at least 72px tall, and people can drag it taller. It shares `Input`'s
 * styles at the `md` size, so the two line up in a form.
 *
 * As with `Input`, give every textarea a label, and set `invalid` rather than
 * restyling the border.
 */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { invalid, className, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      aria-invalid={invalid ? true : undefined}
      className={cn(fieldVariants({ size: "md", invalid: invalid ?? false }), "h-auto min-h-[72px] py-2", className)}
      {...props}
    />
  );
});
