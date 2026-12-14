// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { useRef, type CSSProperties } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Flyout } from "./composer-flyout";

/**
 * Anchored to its own parent and mounted already open, which is the one
 * arrangement the layout pass alone cannot place: React attaches a parent's
 * ref only after its children's layout effects have run, so the flyout
 * measures a null anchor and renders nothing.
 *
 * Every current caller escapes it by mounting with `open` false and flipping
 * it on a later render, by which point the ancestor's ref is attached, so this
 * is the only cover the passive second placement pass has.
 */
function AncestorAnchored() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={anchorRef}>
      <Flyout anchorRef={anchorRef} panelRef={panelRef} open align="top" role="presentation">
        <span>Panel body</span>
      </Flyout>
    </div>
  );
}

/**
 * The composer card as it really is: 764px wide, centred in jsdom's default
 * 1024x768 viewport, 600px down the page. Under `align="top"` this anchor
 * produces minWidth = max(248, 764) = 764 and left = r.right = 894, which
 * overflows, flips to r.left - 764 = -634, and clamps to 8 - a 764px panel
 * pinned to the left edge on top of the transcript.
 */
const CARD_RECT = {
  top: 600,
  left: 130,
  right: 894,
  bottom: 700,
  width: 764,
  height: 100,
  x: 130,
  y: 600,
  toJSON: () => ({}),
} as DOMRect;

function AboveAnchored({ style }: { style?: CSSProperties } = {}) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  return (
    <div ref={anchorRef} style={style}>
      <Flyout
        anchorRef={anchorRef}
        panelRef={panelRef}
        open
        align="above"
        width={320}
        role="presentation"
      >
        <span>Panel body</span>
      </Flyout>
    </div>
  );
}

describe("Flyout", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (HTMLElement.prototype as unknown as { scrollHeight?: number }).scrollHeight;
  });

  it("places a panel anchored to an ancestor and mounted already open", () => {
    render(<AncestorAnchored />);
    // Synchronously: waiting on the animation-frame fallback would let the
    // panel be missing for a frame, which is the defect this pins.
    expect(screen.getByText("Panel body")).toBeInTheDocument();
  });

  it("sits an above-aligned panel on the anchor's top edge at the caller's width", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(CARD_RECT);
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      value: 200,
    });

    render(<AboveAnchored />);
    const panel = screen.getByText("Panel body").parentElement!;

    expect(panel).toHaveStyle({
      // Bottom edge on the anchor's top edge: 768 - 600. A 200px panel
      // therefore starts at y=400, and one twice as tall still ends at 600.
      bottom: "168px",
      // Left edge on the anchor's, not flipped to the far side of it and not
      // clamped to the viewport edge.
      left: "130px",
      // From the caller: a 764px anchor must not produce a 764px panel.
      width: "320px",
      // The room above the anchor, capped at MAX_PANEL_HEIGHT.
      maxHeight: "360px",
    });
    // Placed on the pass that mounted it, with no animation frame flushed:
    // `top` is never set, so the panel cannot be one frame out of position.
    expect(panel.style.top).toBe("");
  });

  /**
   * The composer card is the real `align="above"` anchor and it carries a 1px
   * border plus 20px of padding, so its border box starts 21px left of the
   * textarea's first character. The list has to line up with the text, not the
   * card edge (design §5.2), which the bare-div case above cannot show: with no
   * border and no padding its inset is zero and the two placements coincide.
   */
  it("left-aligns an above panel to the anchor's padding box, not its border box", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(CARD_RECT);
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      value: 200,
    });

    render(<AboveAnchored style={{ borderLeft: "1px solid black", paddingLeft: "20px" }} />);
    const panel = screen.getByText("Panel body").parentElement!;

    // 130 (anchor left) + 1 (border) + 20 (padding).
    expect(panel).toHaveStyle({ left: "151px" });
  });

  /**
   * A submenu trigger low in the viewport: a 200x28 folder row whose bottom
   * sits 40px off a 768px window. Under the old height-derived placement the
   * first pass had no panel to measure, fell back to the 360px cap, concluded
   * the panel could not fit below, and pinned it to the viewport bottom - then
   * a later pass measured for real and moved it. That two-step is the flash.
   */
  it("settles a low align=top panel on the first pass instead of moving it later", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      top: 700,
      left: 200,
      right: 400,
      bottom: 728,
      width: 200,
      height: 28,
      x: 200,
      y: 700,
      toJSON: () => ({}),
    } as DOMRect);
    // A real panel has height. The point is that placement must not consult it.
    Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
      configurable: true,
      value: 320,
    });

    render(<AncestorAnchored />);
    const panel = screen.getByText("Panel body").parentElement!;

    // Grows upward from the row's own bottom edge, not pinned to the window.
    expect(panel).toHaveStyle({ bottom: "40px" });
    // `top` is never written, so height cannot put the panel one frame out.
    expect(panel.style.top).toBe("");
  });
});
