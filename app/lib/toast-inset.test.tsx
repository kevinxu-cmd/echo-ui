import { useRef } from "react";
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TOAST_INSET_VAR, panelInset, useToastInset } from "./toast-inset";

function Panel({ open, width }: { open: boolean; width: number }) {
  const ref = useRef<HTMLElement | null>(null);
  useToastInset(ref, open);
  return (
    <aside
      ref={(el) => {
        ref.current = el;
        if (el) Object.defineProperty(el, "offsetWidth", { configurable: true, value: width });
      }}
    />
  );
}

const inset = () => document.documentElement.style.getPropertyValue(TOAST_INSET_VAR);

describe("toast inset", () => {
  afterEach(() => vi.restoreAllMocks());

  it("measures the resting left edge from the containing block, ignoring the slide transform", () => {
    const parent = document.createElement("div");
    vi.spyOn(parent, "getBoundingClientRect").mockReturnValue({ right: 1900 } as DOMRect);
    const panel = document.createElement("aside");
    Object.defineProperty(panel, "offsetParent", { value: parent });
    Object.defineProperty(panel, "offsetWidth", { value: 420 });
    expect(panelInset(panel, 1920)).toBe(440);
  });

  it("sets the inset while a panel is open and clears it on close", () => {
    const { rerender, unmount } = render(<Panel open width={420} />);
    // No offsetParent in jsdom, so the panel sits flush with the viewport edge.
    expect(inset()).toBe("420px");
    rerender(<Panel open={false} width={420} />);
    expect(inset()).toBe("");
    unmount();
  });

  it("keeps the widest open panel's inset until the last one closes", () => {
    const a = render(<Panel open width={420} />);
    const b = render(<Panel open width={360} />);
    expect(inset()).toBe("420px");
    a.unmount();
    expect(inset()).toBe("360px");
    b.unmount();
    expect(inset()).toBe("");
  });
});
