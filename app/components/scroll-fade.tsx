import type { ComponentPropsWithoutRef, Ref } from "react";
import { useScrollFade, type ScrollFadeAxis } from "~/lib/use-scroll-fade";

type ScrollFadeProps = ComponentPropsWithoutRef<"div"> & {
  /** Forward the underlying scroll element to a ref you control. */
  scrollRef?: Ref<HTMLDivElement | null>;
  /** Which edges fade: the top and bottom (`vertical`, the default), or the left and right (`horizontal`). */
  axis?: ScrollFadeAxis;
};

/**
 * A scrollable `<div>` that fades whichever edge has more content beyond it,
 * so the top fade appears only once there is something above. It is the
 * standard container for scrolling surfaces across the app, from the libraries
 * and Audit Logs to menus and side panels.
 *
 * Use it in place of any `<div className="… overflow-y-auto …">`: pass the same
 * classes, and the fade follows the scroll position. Other div props, such as
 * `onScroll` or `role`, pass straight through. Pass `axis="horizontal"` for a
 * sideways scroller, such as a chip rail or a tab strip, so the fade rides the
 * left and right edges instead.
 *
 * The fade masks the whole element, its border and background included, so put
 * a border or background on a wrapper around it rather than on the scroller.
 *
 * Reach for the `useScrollFade` hook directly when you need to own the element
 * or compose a ref that other code reads.
 */
export function ScrollFade({
  scrollRef,
  axis = "vertical",
  className,
  style,
  children,
  ...rest
}: ScrollFadeProps) {
  const fade = useScrollFade<HTMLDivElement>(scrollRef, axis);
  return (
    <div
      {...rest}
      ref={fade.ref}
      className={className}
      style={{ ...fade.style, ...style }}
    >
      {children}
    </div>
  );
}
