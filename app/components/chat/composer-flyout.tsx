/**
 * Portalled flyout panel shared by the composer's popovers. Extracted from the
 * old dataroom `+` menu so the dataroom picker, the mention list and the agent
 * dropdown all place their panels with the same viewport-clamping math instead
 * of each rolling its own.
 *
 * Anchors to any element, flips left when it would overflow the right edge, and
 * clamps its height to the viewport. `align="top"` lines the panel's top up with
 * the anchor's top; `align="bottom"` lines its bottom up with the anchor's.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
  type AriaRole,
  type ReactNode,
  type RefObject,
} from "react";

import { MAX_PANEL_HEIGHT, placeAbove } from "~/components/chat/composer-flyout-core";
import { Portal } from "~/components/ui/atoms/portal";
import { MENU_SURFACE_CLASS } from "~/components/ui/molecules/menu";
import { cn } from "~/utils/cn";

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export { MAX_PANEL_HEIGHT };

type Coords = {
  /** Set by the anchor-sized modes, which place the panel from its top edge. */
  top?: number;
  /** Set by `align="above"`, which places it from its bottom edge instead. */
  bottom?: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  /** Fixed width, set only by `align="above"`. Omitted, the panel fits content. */
  width?: number;
};

export function Flyout({
  anchorRef,
  panelRef,
  open,
  align = "top",
  width,
  gap = 0,
  role = "presentation",
  label,
  children,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  open: boolean;
  /**
   * `top` and `bottom` open the panel beside the anchor, lining its top or its
   * bottom up with the anchor's. Both size themselves from the anchor, which is
   * what a narrow trigger wants.
   *
   * `above` opens the panel over the anchor, sitting on its top edge and
   * left-aligned to it. It suits an anchor that is a wide container rather than a
   * small trigger, where inheriting the width would produce a panel as wide as
   * the container and push it against the viewport edge.
   */
  align?: "top" | "bottom" | "above";
  /** Panel width in px. `align="above"` only; the other modes ignore it. */
  width?: number;
  /**
   * Air in px between the anchor's top edge and the panel's bottom edge.
   * `align="above"` only. Zero suits an anchor the panel should read as
   * growing out of (the composer card); a small trigger wants a few px, or the
   * panel's border sits on the trigger's own hover pill.
   */
  gap?: number;
  /**
   * Role for the panel root. `presentation` by default, since every panel here
   * holds a search input or a listbox. Never `menu` around anything but
   * menuitems. A `dialog` needs a `label`.
   */
  role?: AriaRole;
  /** Accessible name for the panel root, for roles that need one. */
  label?: string;
  children: ReactNode;
}) {
  const [coords, setCoords] = useState<Coords | null>(null);

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();

    if (align === "above") {
      /*
       * Left-aligned to the anchor's PADDING box, not its border box. The
       * composer card carries a border and 20px of padding, and design §5.2
       * lines the list up with the text inside it rather than with the card's
       * edge - a border-box alignment sits the list visibly left of the
       * textarea's first character. Read off the element so the number cannot
       * drift from the class that sets it; zero for a padding-less anchor.
       */
      const style = window.getComputedStyle(anchor);
      const insetLeft =
        (parseFloat(style.borderLeftWidth) || 0) + (parseFloat(style.paddingLeft) || 0);
      /*
       * The panel is pinned by its bottom edge rather than placed at
       * `r.top - height`. Equivalent once the panel has been measured, but the
       * panel is NOT measured on the pass that first mounts it:
       * `panelRef.current` is still null, so a height-based top would put it a
       * full `maxHeight` too high until the animation-frame pass corrected it.
       * Bottom-anchoring keeps height out of the arithmetic, so the list is
       * right on the frame it appears and grows upward as rows are added.
       */
      setCoords(
        placeAbove({
          rect: { top: r.top, left: r.left },
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          width: width ?? 248,
          insetLeft,
          gap,
        }),
      );
      return;
    }

    const minWidth = Math.max(248, Math.round(r.width));
    let left = r.right;
    if (left + minWidth > window.innerWidth - 8) {
      left = Math.max(8, r.left - minWidth);
    }

    /*
     * Height stays OUT of the position, in both branches - the same rule the
     * "above" mode follows, and for the same reason. `place()` runs first from
     * a layout effect, where `panelRef.current` is still null and the panel's
     * real height is unknowable; deriving `top` from a fallback height put the
     * panel somewhere wrong for one frame and then jumped it once a later pass
     * measured for real. Anchoring an EDGE instead is right on the first frame:
     * grow down from the trigger's top, or, when there is not enough room below
     * and more above, pin the bottom edge to the trigger's bottom and grow up.
     * `maxHeight` does the clamping that `top` used to attempt.
     */
    const roomBelow = window.innerHeight - 8 - r.top;
    const roomAbove = r.bottom - 8;
    const growUp = align === "bottom" || (roomBelow < MAX_PANEL_HEIGHT && roomAbove > roomBelow);

    setCoords(
      growUp
        ? {
            bottom: window.innerHeight - r.bottom,
            left,
            minWidth,
            maxHeight: Math.min(MAX_PANEL_HEIGHT, Math.max(0, roomAbove)),
          }
        : {
            top: r.top,
            left,
            minWidth,
            maxHeight: Math.min(MAX_PANEL_HEIGHT, Math.max(0, roomBelow)),
          },
    );
    // `panelRef` is deliberately absent: placing no longer measures the panel.
  }, [align, anchorRef, width, gap]);

  useIsomorphicLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, place]);

  /**
   * A second, passive placement pass, for a panel anchored to one of its own
   * ancestors and mounted already open. React attaches a parent's ref only
   * after its children's layout effects have run, so the pass above measures a
   * null anchor and the panel stays unrendered. Passive effects run once every
   * ref in the commit is attached, which places it a commit later instead of
   * leaving it invisible until the animation frame.
   */
  useEffect(() => {
    if (open) place();
  }, [open, place]);

  if (!open || !coords) return null;
  return (
    <Portal>
      {/* No entrance/exit animation, deliberately: these panels open on hover
          and remount on every pointer move between rows, so a fade would
          replay constantly and read as flicker rather than motion. Click-open
          callers inherit the same choice, so every composer popover appears
          the same way. */}
      <div
        ref={panelRef}
        role={role}
        aria-label={label}
        className={cn("fixed z-[92] flex flex-col", MENU_SURFACE_CLASS)}
        style={{
          top: coords.top,
          bottom: coords.bottom,
          left: coords.left,
          minWidth: coords.minWidth,
          // Undefined for the anchor-sized modes, which keeps them fitting
          // their content exactly as before.
          width: coords.width,
          maxWidth: "calc(100vw - 16px)",
          maxHeight: coords.maxHeight,
        }}
      >
        {children}
      </div>
    </Portal>
  );
}
