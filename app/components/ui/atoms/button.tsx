import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

import { cn } from "~/utils/cn";
import { Spinner } from "~/components/ui/atoms/spinner";

/** The primary (black) button's fill, finish and hover, for a control that cannot be a <Button>. */
export const PRIMARY_BUTTON_SURFACE =
  "button-bevel bg-[var(--button-primary-fill)] text-[var(--text-inverse)] hover:bg-[var(--button-primary-fill-hover)]";

export const buttonVariants = cva(
  // The press scale is what makes a button feel like it heard the click; it is
  // listed as an explicit property (never `all`) so the colour and the
  // transform can keep their own timings, and it is dropped under
  // prefers-reduced-motion, where the colour shift still carries the feedback.
  "inline-flex items-center justify-center gap-2 font-medium transition-[color,background-color,border-color,transform] duration-base ease-out active:scale-[0.97] disabled:active:scale-100 motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      /** `primary` for the one main action in a view, `secondary` beside it, `outline` on a filled surface, `destructive` for actions that cannot be undone, and `link` for navigation that reads as text. Defaults to `primary`. */
      variant: {
        primary: PRIMARY_BUTTON_SURFACE,
        secondary:
          "bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)] active:bg-[var(--bg-elevated)]",
        outline:
          "border border-border-default bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-control hover:bg-[var(--bg-tertiary)]",
        destructive:
          "border border-[var(--accent-red)]/30 bg-[var(--accent-red-tint)] text-[var(--accent-red)] hover:bg-[var(--accent-red)] hover:text-[var(--text-inverse)]",
        link: "bg-transparent text-[var(--accent-blue)] underline-offset-4 hover:underline",
      },
      /** `md` (36px) is the default; `sm` (32px) suits toolbars, `xs` (24px) dense surfaces, and `icon` is a 36px square that needs an `aria-label`. */
      size: {
        // For buttons that sit inside a dense surface - a toast, a table row -
        // where `sm` reads as a slab next to 12px body copy.
        xs: "h-6 gap-1.5 rounded-sm px-2 text-small",
        sm: "h-8 rounded-sm px-3 text-small",
        md: "h-9 rounded-md px-4 text-body",
        icon: "size-9 rounded-md p-0",
        // The square partner of `sm`, for an icon-only action in a 32px row.
        "icon-sm": "size-8 rounded-sm p-0",
      },
      /** `round` makes a pill, or a circle at the `icon` size. Defaults to `square`. */
      shape: {
        square: "",
        round: "rounded-full",
      },
    },
    compoundVariants: [{ variant: "link", class: "h-auto px-0" }],
    defaultVariants: { variant: "primary", size: "md", shape: "square" },
  },
);

// `title` is left out on purpose: a hover hint is a <Tooltip>, which reaches keyboard users and translates.
export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title"> &
  VariantProps<typeof buttonVariants> & {
    /** Renders the child element, such as a link, with the button's styles instead of a `<button>`. */
    asChild?: boolean;
    /** Shows a spinner in place of `leftIcon`, disables the button, and sets `aria-busy`. */
    isLoading?: boolean;
    /** Icon before the label. Not added with `asChild`. */
    leftIcon?: ReactNode;
    /** Icon after the label. Not added with `asChild`. */
    rightIcon?: ReactNode;
  };

/**
 * The primary action control, in five variants and four sizes.
 *
 * Use one `primary` button per view, on the action that view exists to
 * perform. `secondary` is its quiet companion; `outline` is for actions on a
 * surface that already has a fill, where a bare secondary would disappear.
 * Reserve `destructive` for actions that remove something a person cannot get
 * back, and use `link` for navigation that should read as text.
 *
 * `md` is the default size. `sm` suits toolbars and panel headers, `xs` suits
 * dense surfaces such as a toast or a table row, and `icon` is square and needs
 * an `aria-label`, since it has no text to name it.
 *
 * Do not pass color, spacing, radius, or type classes through `className`. The
 * button owns those, and a one-off override is how a system stops being one. If
 * a design needs a treatment no variant provides, add a variant to the button,
 * so it is available everywhere and documented here. Layout is the exception:
 * width and margin belong to the parent, and read better as a `gap` on the
 * container than as a margin on the button.
 *
 * With `asChild`, the button styles its child instead of rendering a
 * `<button>`, which is how a link gets a button's look. The child keeps its own
 * content, so `leftIcon`, `rightIcon`, and the loading spinner are not added,
 * and a disabled or loading button marks its child with `aria-disabled` and
 * takes it out of the tab order.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    className,
    variant,
    size,
    shape,
    asChild = false,
    isLoading = false,
    leftIcon,
    rightIcon,
    children,
    disabled,
    type,
    onClick,
    ...props
  },
  ref,
) {
  const Comp = asChild ? Slot : "button";
  const left = isLoading ? <Spinner /> : leftIcon;
  const isDisabled = disabled || isLoading;

  // When asChild, the child (often a non-<button>, e.g. a link) can't carry a native
  // `disabled`, so we mirror the guard with aria-disabled, drop it from the tab order,
  // suppress activation, and dim it — preserving the same "looks disabled, can't be
  // used" guarantee the native <button> branch gives.
  const handleClick: typeof onClick =
    asChild && isDisabled
      ? (event) => {
          event.preventDefault();
          event.stopPropagation();
        }
      : onClick;

  // `onClick` and `aria-busy` are placed after {...props} so the loading/disabled guard
  // stays the single source of truth (a caller cannot override it). When asChild, the
  // child element owns its layout, so leftIcon/rightIcon/Spinner are not injected.
  return (
    <Comp
      ref={ref}
      className={cn(
        buttonVariants({ variant, size, shape }),
        asChild && isDisabled && "pointer-events-none opacity-60",
        className,
      )}
      {...(asChild
        ? { "aria-disabled": isDisabled || undefined, tabIndex: isDisabled ? -1 : undefined }
        : { type: type ?? "button", disabled: isDisabled })}
      {...props}
      onClick={handleClick}
      aria-busy={isLoading || undefined}
    >
      {asChild ? (
        children
      ) : (
        <>
          {left}
          {children}
          {rightIcon}
        </>
      )}
    </Comp>
  );
});
