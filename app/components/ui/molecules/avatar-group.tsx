import type { ComponentPropsWithRef } from "react";
import type { VariantProps } from "class-variance-authority";

import { cn } from "~/utils/cn";
import { Avatar, avatarVariants, type AvatarProps } from "../atoms/avatar";
import { Tooltip } from "./tooltip";

/** How far each avatar slides over the one before it: a fifth of its width, so two initials stay whole. */
const GROUP_OVERLAP = { sm: "-ml-1", md: "-ml-1.5", lg: "-ml-2" } as const;

export type AvatarGroupPerson = Pick<AvatarProps, "name" | "src" | "initials" | "alt"> & {
  /** Stable key for the person; never rendered as a DOM id. */
  id: string;
};

export type AvatarGroupProps = ComponentPropsWithRef<"div"> &
  VariantProps<typeof avatarVariants> & {
    people: readonly AvatarGroupPerson[];
    /** Avatars shown before the rest collapse into a "+N" chip. */
    max?: number;
  };

/**
 * Overlapping stack of avatars. Each one is ringed in the page background so
 * the overlap reads as a stack, names its person in a Tooltip on hover, and
 * past `max` the rest collapse into a "+N" chip. Name the group with
 * `aria-label` (the avatars are visual only).
 */
export function AvatarGroup({ people, max = 4, size, className, ...props }: AvatarGroupProps) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  const overlap = GROUP_OVERLAP[size ?? "md"];
  const ring = "ring-2 ring-[var(--bg-primary)]";
  return (
    <div role="group" className={cn("flex items-center", className)} {...props}>
      {shown.map(({ id, ...person }, index) => (
        <Tooltip key={id} label={person.name}>
          <Avatar {...person} size={size} className={cn(ring, index > 0 && overlap)} />
        </Tooltip>
      ))}
      {extra > 0 ? (
        <span className={cn(avatarVariants({ size }), ring, shown.length > 0 && overlap)}>+{extra}</span>
      ) : null}
    </div>
  );
}
