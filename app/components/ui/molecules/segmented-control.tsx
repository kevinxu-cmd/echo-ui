import { useRef } from "react";
import type { ComponentPropsWithRef, KeyboardEvent } from "react";

import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const SIZES = {
  /** 26px tall: dense debug toolbars, where the switch sits beside 11px chips.
      The pill paints 20px; the ::before stretches each button's hit target to
      the 24px WCAG 2.5.8 minimum, inside the track's 3px padding. */
  xs: "relative px-2 py-[2px] before:absolute before:inset-x-0 before:-inset-y-[2px] before:content-['']",
  /** 30px tall: fits 32px toolbars. */
  sm: "px-[10px] py-[4px]",
  /** 32px tall: fits page headers and 38px toolbars. */
  md: "px-3 py-[5px]",
} as const;

/** Size names in scale order - the one list Storybook controls enumerate. */
export const SEGMENTED_CONTROL_SIZES = Object.keys(SIZES) as (keyof typeof SIZES)[];

/**
 * The keyboard model of a radio group, shared by every single-choice switch:
 * only the selected option is in the tab order, and the arrow keys move and
 * select in one step (Home/End jump to the ends), skipping disabled options.
 * Spread `groupProps` on the `radiogroup` and `itemProps(index)` on each radio.
 */
export function useRovingRadio<T extends string>(
  options: readonly { value: T; disabled?: boolean }[],
  value: T,
  onValueChange: (value: T) => void,
) {
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const enabled = options
    .map((option, index) => ({ option, index }))
    .filter(({ option }) => !option.disabled);
  // Keep the group tabbable even when `value` points at a disabled option.
  const rovingValue = enabled.some(({ option }) => option.value === value)
    ? value
    : enabled[0]?.option.value;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const { key } = event;
    const forward = key === "ArrowRight" || key === "ArrowDown";
    const backward = key === "ArrowLeft" || key === "ArrowUp";
    if ((!forward && !backward && key !== "Home" && key !== "End") || enabled.length === 0) return;
    event.preventDefault();
    let next;
    if (key === "Home") {
      next = enabled[0];
    } else if (key === "End") {
      next = enabled[enabled.length - 1];
    } else {
      const current = enabled.findIndex(({ option }) => option.value === value);
      const from = current === -1 ? (forward ? enabled.length - 1 : 0) : current;
      next = enabled[(from + (forward ? 1 : -1) + enabled.length) % enabled.length];
    }
    if (next.option.value !== value) onValueChange(next.option.value);
    buttonRefs.current[next.index]?.focus();
  };

  return {
    onKeyDown,
    itemProps: (index: number) => ({
      ref: (el: HTMLButtonElement | null) => {
        buttonRefs.current[index] = el;
      },
      tabIndex: options[index]?.value === rovingValue ? 0 : -1,
    }),
  };
}

export type SegmentedControlOption<T extends string> = {
  value: T;
  label: string;
  disabled?: boolean;
  title?: string;
};

export type SegmentedControlProps<T extends string> = Omit<
  ComponentPropsWithRef<"div">,
  "children" | "defaultValue" | "onChange" | "role"
> & {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  size?: keyof typeof SIZES;
  "aria-label": string;
};

/**
 * macOS-style segmented switch: grey track, raised white pill on the active
 * segment. Arrow keys move and select in one step, skipping disabled
 * segments, which explain themselves through their `title`.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  size = "md",
  className,
  onKeyDown,
  ...props
}: SegmentedControlProps<T>) {
  const roving = useRovingRadio(options, value, onValueChange);

  return (
    <div
      {...props}
      role="radiogroup"
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!event.defaultPrevented) roving.onKeyDown(event);
      }}
      className={cn(
        "inline-flex shrink-0 items-center rounded-[10px] bg-[var(--bg-tertiary)] p-[3px]",
        className,
      )}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <Tooltip key={option.value} label={option.title}>
            <button
              {...roving.itemProps(index)}
              type="button"
              role="radio"
              aria-checked={active}
              aria-disabled={option.disabled || undefined}
              disabled={option.disabled}
              onClick={() => onValueChange(option.value)}
              className={cn(
                "rounded-[8px] text-small font-medium leading-4 transition-colors duration-base ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                SIZES[size],
                active
                  ? "bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-control-thumb"
                  : option.disabled
                    ? "cursor-not-allowed text-[var(--text-disabled)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
              )}
            >
              {option.label}
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}
