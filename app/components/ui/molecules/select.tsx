import type { ComponentPropsWithRef } from "react";
import * as RadixSelect from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

import { MENU_ROW_CLASS, MENU_SURFACE_CLASS, MENU_TRAILING_ICON_CLASS } from "~/components/ui/molecules/menu";
import { cn } from "~/utils/cn";
import { fieldVariants } from "~/components/ui/atoms/input";
import { useOverlayContainer } from "~/components/ui/atoms/portal";

/**
 * Radix's root: controlled (`value`/`onValueChange`) or not (`defaultValue`).
 * Inside a `<form>` it renders a hidden native `<select>`, so `name`,
 * `required` and `form` submit like a native control.
 */
export const Select = RadixSelect.Root;
export const SelectValue = RadixSelect.Value;

export type SelectTriggerProps = ComponentPropsWithRef<typeof RadixSelect.Trigger> & {
  size?: "sm" | "md";
  invalid?: boolean;
};

export function SelectTrigger({ size = "md", invalid, className, children, ...props }: SelectTriggerProps) {
  return (
    <RadixSelect.Trigger
      aria-invalid={invalid ? true : undefined}
      className={cn(
        fieldVariants({ size, invalid: invalid ?? false }),
        "inline-flex items-center justify-between gap-2 text-left data-[placeholder]:text-[var(--text-muted)]",
        className,
      )}
      {...props}
    >
      {children}
      <RadixSelect.Icon asChild>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-[var(--text-muted)]" />
      </RadixSelect.Icon>
    </RadixSelect.Trigger>
  );
}

export function SelectContent({ className, children, ...props }: ComponentPropsWithRef<typeof RadixSelect.Content>) {
  const container = useOverlayContainer();
  return (
    <RadixSelect.Portal container={container}>
      <RadixSelect.Content
        position="popper"
        sideOffset={6}
        className={cn(
          "z-overlay max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)]",
          MENU_SURFACE_CLASS,
          // The Menu molecule's motion: grow out of, and shrink back into, the trigger side.
          "origin-[var(--radix-select-content-transform-origin)] motion-safe:data-[state=open]:animate-menu-in motion-safe:data-[state=closed]:animate-menu-out",
          className,
        )}
        {...props}
      >
        <RadixSelect.Viewport className="max-h-[inherit] overflow-y-auto overscroll-contain">
          {children}
        </RadixSelect.Viewport>
      </RadixSelect.Content>
    </RadixSelect.Portal>
  );
}

export function SelectItem({ className, children, ...props }: ComponentPropsWithRef<typeof RadixSelect.Item>) {
  return (
    <RadixSelect.Item
      className={cn(
        MENU_ROW_CLASS,
        // Radix focuses the picked item on open, even from a click; the highlight already marks it.
        "text-[var(--text-primary)] focus-visible:shadow-none",
        className,
      )}
      {...props}
    >
      <RadixSelect.ItemText>{children}</RadixSelect.ItemText>
      <RadixSelect.ItemIndicator asChild>
        <Check aria-hidden className={cn(MENU_TRAILING_ICON_CLASS, "ml-auto text-[var(--text-primary)]")} />
      </RadixSelect.ItemIndicator>
    </RadixSelect.Item>
  );
}
