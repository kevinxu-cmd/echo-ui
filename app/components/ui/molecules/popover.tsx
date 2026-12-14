import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from "react";
import * as RadixPopover from "@radix-ui/react-popover";

import { useOverlayContainer } from "~/components/ui/atoms/portal";
import { cn } from "~/utils/cn";

/**
 * A panel of controls that opens from a trigger and stays open while the reader
 * works in it, such as a set of filters or the pages of a collapsed sidebar
 * group.
 *
 * Build it from its parts. `Popover` holds the open state (pass `open` and
 * `onOpenChange` to control it), `PopoverTrigger` wraps the control that opens
 * it (usually a `Button`, with `asChild`), and `PopoverContent` is the panel.
 * `PopoverClose` wraps a control inside the panel that closes it.
 *
 * Give the panel an `aria-label` that names what it holds. For a list of
 * actions, use `Menu`, and for choosing one value from a list, use `Select`.
 */
export const Popover = RadixPopover.Root;
/** The wrapper for the control that opens the popover. Use `asChild` to keep your own `Button`. */
export const PopoverTrigger = RadixPopover.Trigger;
/** The wrapper for a control inside the panel that closes it. */
export const PopoverClose = RadixPopover.Close;
/** Positions the content against a wider element than the trigger (e.g. a whole card). */
export const PopoverAnchor = RadixPopover.Anchor;

/** The popover's panel, rendered in a portal 6px from its trigger and aligned to the trigger's end. */
export const PopoverContent = forwardRef<
  ElementRef<typeof RadixPopover.Content>,
  ComponentPropsWithoutRef<typeof RadixPopover.Content>
>(function PopoverContent({ className, align = "end", sideOffset = 6, children, ...props }, ref) {
  const container = useOverlayContainer();
  return (
    <RadixPopover.Portal container={container}>
      <RadixPopover.Content
        ref={ref}
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-overlay rounded-lg bg-[var(--bg-primary)] p-3 shadow-elevation-2",
          // The Menu molecule's motion: grows out of the trigger side and shrinks back into it.
          "origin-[var(--radix-popover-content-transform-origin)]",
          "motion-safe:data-[state=open]:animate-menu-in motion-safe:data-[state=closed]:animate-menu-out",
          className,
        )}
        {...props}
      >
        {children}
      </RadixPopover.Content>
    </RadixPopover.Portal>
  );
});
