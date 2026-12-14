import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ScrollFade } from "~/components/scroll-fade";
import { SCROLL_FADE_INSET_ATTR } from "~/lib/use-scroll-fade";

describe("ScrollFade", () => {
  it("stops the rubber-band bounce when it holds a sticky part", async () => {
    render(
      <ScrollFade data-testid="scroller">
        <div {...{ [SCROLL_FADE_INSET_ATTR]: "top" }}>Header</div>
      </ScrollFade>,
    );
    await waitFor(() => expect(screen.getByTestId("scroller").style.overscrollBehaviorY).toBe("none"));
  });

  it("leaves overscroll alone without one", async () => {
    render(
      <ScrollFade data-testid="scroller">
        <div>Row</div>
      </ScrollFade>,
    );
    // One frame for the hook's measurement to land.
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    expect(screen.getByTestId("scroller").style.overscrollBehaviorY).toBe("");
  });
});
