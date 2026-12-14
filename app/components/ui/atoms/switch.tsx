import type { ComponentPropsWithRef } from "react";

import { cn } from "~/utils/cn";

/**
 * The one toggle switch. `Switch` owns its own interaction; `SwitchTrack` is
 * the visual alone, for rows that already handle the click and the ARIA state
 * (a `MenuSwitchItem`, a table cell, a label-wrapped field).
 *
 * Geometry is a 3px inset on every side, so the knob reads centred at rest and
 * at the end of its travel: md is 40x24 with an 18px knob, sm is 34x20 with 14.
 */
const SIZES = {
  md: { track: "h-[24px] w-[40px]", knob: "size-[18px]", off: "translate-x-[3px]", on: "translate-x-[19px]" },
  sm: { track: "h-[20px] w-[34px]", knob: "size-[14px]", off: "translate-x-[3px]", on: "translate-x-[17px]" },
} as const;

export type SwitchSize = keyof typeof SIZES;

export type SwitchTrackProps = {
  on: boolean;
  size?: SwitchSize;
  className?: string;
};

export function SwitchTrack({ on, size = "md", className }: SwitchTrackProps) {
  const sizeClasses = SIZES[size];
  return (
    <span
      aria-hidden
      className={cn(
        "relative inline-flex shrink-0 items-center rounded-full transition-colors duration-base ease-out",
        sizeClasses.track,
        on ? "bg-[var(--accent-orange)]" : "bg-[var(--border-default)]",
        className,
      )}
    >
      <span
        className={cn(
          "inline-block rounded-full bg-white shadow-elevation-1 transition-transform duration-base ease-out",
          sizeClasses.knob,
          on ? sizeClasses.on : sizeClasses.off,
        )}
      />
    </span>
  );
}

// `title` is left out on purpose: a hover hint is a <Tooltip>, which reaches keyboard users and translates.
export type SwitchProps = Omit<ComponentPropsWithRef<"button">, "onChange" | "children" | "value" | "title"> & {
  on: boolean;
  onChange: (next: boolean) => void;
  /** The switch carries no visible text: name it here, or with a `<label htmlFor>` / `aria-labelledby`. */
  ariaLabel?: string;
  size?: SwitchSize;
};

/**
 * An on-off switch for a setting that takes effect as soon as it flips.
 *
 * `Switch` is controlled: pass `on` and an `onChange` that receives the next
 * value. The switch has no visible text, so name the setting (not the action)
 * with `ariaLabel`, a `<label htmlFor>`, or `aria-labelledby`. For selecting
 * items in a list, use `Checkbox`.
 *
 * `SwitchTrack` is the visual alone. Use it inside a row that already handles
 * the click and the ARIA state, such as a `MenuSwitchItem`, so there is never
 * a control nested inside a control.
 *
 * `md` (40 by 24px) is the default size; `sm` (34 by 20px) suits dense rows
 * and menus.
 */
export function Switch({ on, onChange, ariaLabel, size = "md", disabled = false, className, onClick, ...props }: SwitchProps) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled}
      {...props}
      role="switch"
      aria-checked={on}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onChange(!on);
      }}
      className={cn(
        "inline-flex shrink-0 rounded-full focus-visible:shadow-[var(--shadow-focus)] focus-visible:outline-none",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
        className,
      )}
    >
      <SwitchTrack on={on} size={size} />
    </button>
  );
}
