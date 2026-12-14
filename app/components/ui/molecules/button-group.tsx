import { type HTMLAttributes } from "react";

import { cn } from "~/utils/cn";

const ATTACHED =
  "inline-flex items-center [&>*:not(:first-child)]:rounded-l-none [&>*:not(:last-child)]:rounded-r-none [&>*:not(:first-child)]:-ml-px";
const SPACED = "inline-flex items-center gap-2";

export type ButtonGroupProps = HTMLAttributes<HTMLDivElement> & {
  /** Joins the buttons into one control. `false` spaces them 8px apart instead. */
  attached?: boolean;
};

/**
 * A row of related buttons, either joined into one control or spaced apart.
 *
 * `attached` is the default: the buttons share their borders, which says
 * these belong together. Use it for a tight set of related actions, such as a
 * formatting toolbar. Set `attached={false}` for actions that merely sit side
 * by side, such as Cancel and Save; joining those implies a relationship that
 * is not there.
 *
 * The group has the `group` role. Give it an `aria-label` when the buttons
 * need a shared name. For a set of options where one is selected, use
 * `SegmentedControl`, which carries the selection and its keyboard behavior.
 */
export function ButtonGroup({ attached = true, className, ...props }: ButtonGroupProps) {
  return <div role="group" className={cn(attached ? ATTACHED : SPACED, className)} {...props} />;
}
