// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { OverlayScrollArea } from "./overlay-scroll-area";

/** jsdom lays nothing out, so give the viewport the box a real panel would have. */
function sizeViewport(viewport: HTMLElement, { scrollHeight, clientHeight }: { scrollHeight: number; clientHeight: number }) {
  let scrollTop = 0;
  Object.defineProperty(viewport, "scrollHeight", { configurable: true, get: () => scrollHeight });
  Object.defineProperty(viewport, "clientHeight", { configurable: true, get: () => clientHeight });
  Object.defineProperty(viewport, "scrollTop", {
    configurable: true,
    get: () => scrollTop,
    set: (next: number) => {
      scrollTop = Math.min(Math.max(next, 0), scrollHeight - clientHeight);
    },
  });
  fireEvent.scroll(viewport);
}

function setup() {
  const view = render(
    <OverlayScrollArea>
      <p>First section</p>
    </OverlayScrollArea>,
  );
  const viewport = screen.getByText("First section").parentElement as HTMLElement;
  const thumb = view.container.querySelector<HTMLElement>("[data-overlay-scroll-thumb]");
  if (!thumb) throw new Error("no thumb");
  return { viewport, thumb };
}

describe("OverlayScrollArea", () => {
  it("draws no thumb when the content fits", async () => {
    const { viewport, thumb } = setup();
    sizeViewport(viewport, { scrollHeight: 400, clientHeight: 400 });
    await waitFor(() => expect(thumb.hidden).toBe(true));
  });

  it("sizes the thumb to the visible share and follows the scroll", async () => {
    const { viewport, thumb } = setup();
    sizeViewport(viewport, { scrollHeight: 800, clientHeight: 400 });
    await waitFor(() => expect(thumb.style.height).toBe("198px"));
    expect(thumb.hidden).toBe(false);
    expect(thumb.style.transform).toBe("translateY(2px)");

    viewport.scrollTop = 400;
    fireEvent.scroll(viewport);
    await waitFor(() => expect(thumb.style.transform).toBe("translateY(200px)"));
  });

  it("scrolls the content when the thumb is dragged", async () => {
    const user = userEvent.setup();
    const { viewport, thumb } = setup();
    sizeViewport(viewport, { scrollHeight: 800, clientHeight: 400 });
    await waitFor(() => expect(thumb.style.height).toBe("198px"));

    // 99px of a 198px travel is half way: 200 of the 400px the content can scroll.
    await user.pointer([
      { keys: "[MouseLeft>]", target: thumb, coords: { clientY: 10 } },
      { target: thumb, coords: { clientY: 109 } },
      { keys: "[/MouseLeft]", target: thumb },
    ]);
    expect(viewport.scrollTop).toBeCloseTo(200);

    // Released: moving over the thumb no longer scrolls.
    await user.pointer({ target: thumb, coords: { clientY: 180 } });
    expect(viewport.scrollTop).toBeCloseTo(200);
  });

  it("ends the drag when pointer capture is lost without a pointerup", async () => {
    const user = userEvent.setup();
    const { viewport, thumb } = setup();
    sizeViewport(viewport, { scrollHeight: 800, clientHeight: 400 });
    await waitFor(() => expect(thumb.style.height).toBe("198px"));

    await user.pointer([
      { keys: "[MouseLeft>]", target: thumb, coords: { clientY: 10 } },
      { target: thumb, coords: { clientY: 109 } },
    ]);
    expect(viewport.scrollTop).toBeCloseTo(200);
    fireEvent.lostPointerCapture(thumb, { pointerId: 1 });

    // The button is still down, but the drag is over: further moves do not scroll.
    await user.pointer({ target: thumb, coords: { clientY: 180 } });
    expect(viewport.scrollTop).toBeCloseTo(200);
  });
});
