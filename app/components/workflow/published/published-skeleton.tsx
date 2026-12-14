/**
 * Ghost of the published view's empty outcome strip.
 *
 * Its bars (and the ghosted figures on the Overview and Runs tabs) are the
 * Skeleton atom with `pulse={false}`: a pulsing skeleton is a promise that
 * content is on its way, and here nothing is in flight - the figures stay
 * empty until somebody runs the workflow. The shape still previews the
 * layout, and the caller pairs it with a line saying why it is empty, so it
 * never reads as a stalled load.
 */

import { Skeleton } from "~/components/ui/atoms/skeleton";

/** Ghost of the last-24-outcomes strip: same bar geometry, no lifecycle color. */
export function GhostOutcomeStrip({ count = 24 }: { count?: number }) {
  return (
    <div aria-hidden className="flex h-[15px] items-stretch gap-[3px]">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} pulse={false} shape="block" className="h-auto w-[6px] shrink rounded-[2px]" />
      ))}
    </div>
  );
}
