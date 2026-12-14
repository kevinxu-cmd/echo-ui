import type { ReactNode } from "react";
import * as RadixHoverCard from "@radix-ui/react-hover-card";

import { useOverlayContainer } from "~/components/ui/atoms/portal";
import { cn } from "~/utils/cn";

export type HoverCardProps = {
  /** Rich content shown in the card. Supplementary only - never the sole home of a fact. */
  content: ReactNode;
  side?: RadixHoverCard.HoverCardContentProps["side"];
  align?: RadixHoverCard.HoverCardContentProps["align"];
  sideOffset?: number;
  openDelay?: number;
  closeDelay?: number;
  /** Controlled open state, for a trigger that must close the card itself (e.g. when a drag starts). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Single trigger element; must forward its ref (rendered via Radix `asChild`). */
  children: ReactNode;
  className?: string;
};

/**
 * Richer detail on hover, for a preview a tooltip cannot hold, such as a
 * person, a document, or a run.
 *
 * Use a hover card when the point is to save a navigation. Use a `Tooltip` for
 * a short label that names what a control does.
 *
 * Everything in a hover card must also be reachable another way. It opens
 * when the pointer rests on the trigger or the trigger takes keyboard focus,
 * but never on touch, and keyboard users cannot move into it, so keep links
 * and buttons out of it and never make it the only home of a fact.
 *
 * The card opens after 200ms and closes 80ms after the pointer leaves, so
 * moving the pointer onto the card keeps it open. It is 224px wide and opens
 * to the right of the trigger unless you set `side`.
 */
export function HoverCard({
  content,
  side = "right",
  align = "start",
  sideOffset = 4,
  openDelay = 200,
  closeDelay = 80,
  open,
  onOpenChange,
  children,
  className,
}: HoverCardProps) {
  const container = useOverlayContainer();
  return (
    <RadixHoverCard.Root openDelay={openDelay} closeDelay={closeDelay} open={open} onOpenChange={onOpenChange}>
      <RadixHoverCard.Trigger asChild>{children}</RadixHoverCard.Trigger>
      <RadixHoverCard.Portal container={container}>
        <RadixHoverCard.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          className={cn(
            "z-overlay w-[224px] select-none rounded-[8px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-[10px] py-[8px] text-small text-[var(--text-primary)] shadow-elevation-1 [transform-origin:var(--radix-hover-card-content-transform-origin)]",
            // The Tooltip's motion: grows from the trigger, shrinks back on
            // close, and keeps only the fade under reduced motion.
            "motion-safe:data-[state=open]:animate-tooltip-in motion-safe:data-[state=closed]:animate-tooltip-out",
            "motion-reduce:data-[state=open]:animate-tooltip-fade-in motion-reduce:data-[state=closed]:animate-tooltip-fade-out",
            className,
          )}
        >
          {content}
        </RadixHoverCard.Content>
      </RadixHoverCard.Portal>
    </RadixHoverCard.Root>
  );
}
