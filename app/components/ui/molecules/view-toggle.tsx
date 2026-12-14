import type { ComponentPropsWithRef } from "react";
import { LayoutGrid, List } from "lucide-react";
import { useTranslation } from "react-i18next";

import { cn } from "~/utils/cn";
import { useRovingRadio } from "~/components/ui/molecules/segmented-control";

export type ViewToggleValue = "grid" | "list";

const SIZES = {
  /** Fits 32px toolbars (Agent Library search field). */
  sm: { button: "size-5", icon: "size-3" },
  /** Fits 38px toolbars (chat setup wizard search field). */
  md: { button: "size-6", icon: "size-3.5" },
} as const;

const OPTIONS = [
  { value: "grid", labelKey: "viewToggle.grid", fallback: "Grid view", icon: LayoutGrid },
  { value: "list", labelKey: "viewToggle.list", fallback: "List view", icon: List },
] as const;

export type ViewToggleProps = Omit<ComponentPropsWithRef<"div">, "children" | "defaultValue" | "onChange" | "role"> & {
  value: ViewToggleValue;
  onValueChange: (value: ViewToggleValue) => void;
  size?: keyof typeof SIZES;
};

/**
 * Grid/list layout switch, promoted from the chat setup wizard's agent
 * selector so the Agent Library and the wizard share one control. A radio
 * group: one tab stop, arrow keys move and select, Home/End jump to the ends.
 */
export function ViewToggle({ value, onValueChange, size = "md", className, onKeyDown, ...props }: ViewToggleProps) {
  const { t } = useTranslation();
  const roving = useRovingRadio(OPTIONS, value, onValueChange);
  const sizeClasses = SIZES[size];
  return (
    <div
      aria-label={t("viewToggle.label", "Layout")}
      {...props}
      role="radiogroup"
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!event.defaultPrevented) roving.onKeyDown(event);
      }}
      className={cn(
        "inline-flex items-center gap-0.5 rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-0.5",
        className,
      )}
    >
      {OPTIONS.map(({ value: option, labelKey, fallback, icon: Icon }, index) => (
        <button
          key={option}
          {...roving.itemProps(index)}
          type="button"
          role="radio"
          aria-checked={value === option}
          aria-label={t(labelKey, fallback)}
          onClick={() => onValueChange(option)}
          className={cn(
            "flex items-center justify-center rounded-[6px] transition-colors duration-fast ease-out focus:outline-none focus-visible:shadow-[var(--shadow-focus)]",
            sizeClasses.button,
            value === option
              ? "bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-control-thumb"
              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
          )}
        >
          <Icon className={sizeClasses.icon} strokeWidth={2} aria-hidden />
        </button>
      ))}
    </div>
  );
}
