import { createElement, type ElementType, type HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "~/utils/cn";

export const textVariants = cva("", {
  variants: {
    /** A step of the type scale; `h1` to `h7` use the heading face. `Text` defaults to `body`, and `Heading` to the step of its `level`. */
    size: {
      h1: "font-heading text-h1",
      h2: "font-heading text-h2",
      h3: "font-heading text-h3",
      h4: "font-heading text-h4",
      h5: "font-heading text-h5",
      h6: "font-heading text-h6",
      h7: "font-heading text-h7",
      paragraph: "font-body text-paragraph",
      body: "font-body text-body",
      small: "font-body text-small",
      caption: "font-body text-caption",
    },
    /** Font weight. Without it, the text keeps the weight it inherits. */
    weight: {
      regular: "font-normal",
      "mid-regular": "font-mid-regular",
      medium: "font-medium",
      semibold: "font-semibold",
      bold: "font-bold",
    },
    /** Text color, from the theme's text tokens. `inverse` is for text on an inverse surface. */
    color: {
      primary: "text-[var(--text-primary)]",
      secondary: "text-[var(--text-secondary)]",
      muted: "text-[var(--text-muted)]",
      disabled: "text-[var(--text-disabled)]",
      inverse: "text-[var(--text-inverse)]",
    },
    /** Horizontal alignment. */
    align: { left: "text-left", center: "text-center", right: "text-right" },
    /** Keeps the text to one line and ends it with an ellipsis. */
    truncate: { true: "truncate" },
  },
  defaultVariants: { size: "body" },
});

// `color` is the design system's text color, not the legacy HTML attribute.
export type TextProps = Omit<HTMLAttributes<HTMLElement>, "color"> &
  VariantProps<typeof textVariants> & {
    /** The element to render, such as `span`. Defaults to `p`. */
    as?: ElementType;
  };

/**
 * Copy set on the type scale, in the sizes, weights, and colors the design
 * system defines.
 *
 * Use `Text` instead of a bare `<p>` with a size class: its `size` prop
 * accepts only the steps of the scale. It renders a `<p>` by default; set `as`
 * for another element, such as a `span` inside a row.
 *
 * `body` is the default size and carries interface copy. `paragraph` carries
 * running prose, `small` and `caption` carry labels and metadata, and the `h1`
 * to `h7` steps use the heading face.
 *
 * `Heading` is the same component with the level and the size tied together,
 * which keeps the document outline honest. Set `level` for the outline, and
 * override `size` only when the visual hierarchy differs from the semantic
 * one, as in a dialog title that is an `h2` set at the `h7` size.
 */
export function Text({ as = "p", size, weight, color, align, truncate, className, ...props }: TextProps) {
  return createElement(as, {
    className: cn(textVariants({ size, weight, color, align, truncate }), className),
    ...props,
  });
}

type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type HeadingProps = Omit<TextProps, "as"> & {
  /** The heading level, from 1 to 6. Sets the element and, unless `size` is given, the size. */
  level: HeadingLevel;
};

/** A heading whose element and size follow `level`: `level={2}` renders an `<h2>` at the `h2` size unless `size` overrides it. */
export function Heading({ level, size, ...props }: HeadingProps) {
  return <Text as={`h${level}` as ElementType} size={size ?? (`h${level}` as NonNullable<TextProps["size"]>)} {...props} />;
}
