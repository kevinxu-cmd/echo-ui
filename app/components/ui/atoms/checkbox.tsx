import type { ComponentPropsWithRef } from "react";
import { Check, Minus } from "lucide-react";
import { cn } from "~/utils/cn";

// `title` is left out on purpose: a hover hint is a <Tooltip>, which reaches keyboard users and translates.
export type CheckboxProps = Omit<ComponentPropsWithRef<"button">, "onChange" | "children" | "value" | "title"> & {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  /** The accessible name, unless a `<label htmlFor>` or `aria-labelledby` already names it. */
  ariaLabel?: string;
};

const BOX =
  "flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-solid transition-colors duration-fast ease-out";
const ON = "border-[var(--accent-blue)] bg-[var(--accent-blue)] text-[var(--text-inverse)]";
const OFF = "border-[var(--border-default)] bg-[var(--bg-primary)]";

function Glyph({ checked, indeterminate }: { checked: boolean; indeterminate?: boolean }) {
  if (indeterminate) return <Minus className="size-[11px]" strokeWidth={3.2} aria-hidden />;
  if (checked) return <Check className="size-[11px]" strokeWidth={3.2} aria-hidden />;
  return null;
}

/**
 * Selection checkbox for list rows and select-all headers (spec D3: blue).
 * Keyboard matches a native checkbox: Space toggles, Enter does not. Every
 * other prop reaches the button, so it can be a Radix `asChild` trigger.
 */
export function Checkbox({
  checked,
  indeterminate,
  onChange,
  ariaLabel,
  className,
  onClick,
  onKeyDown,
  ...props
}: CheckboxProps) {
  const on = checked || indeterminate;
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      {...props}
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      onClick={(event) => {
        onClick?.(event);
        // A row-selection checkbox must not also activate the row it sits in.
        event.stopPropagation();
        // As on a native checkbox, a caller's preventDefault() cancels the toggle.
        if (!event.defaultPrevented) onChange();
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        // A button activates on Enter; a checkbox does not. The event still
        // bubbles, so a form or row can act on it.
        if (event.key === "Enter") event.preventDefault();
      }}
      className={cn(
        BOX,
        "focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:opacity-30",
        on ? ON : cn(OFF, "hover:border-[var(--border-strong)]"),
        className,
      )}
    >
      <Glyph checked={checked} indeterminate={indeterminate} />
    </button>
  );
}

/**
 * The checkbox's look with none of its behaviour, for a row that is itself the
 * control (`role="checkbox"` on the row's button). Nesting the real `Checkbox`
 * there would put a button inside a button, so the row borrows the mark.
 */
export function CheckboxMark({
  checked,
  indeterminate,
  className,
}: {
  checked: boolean;
  indeterminate?: boolean;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn(BOX, checked || indeterminate ? ON : OFF, className)}>
      <Glyph checked={checked} indeterminate={indeterminate} />
    </span>
  );
}
