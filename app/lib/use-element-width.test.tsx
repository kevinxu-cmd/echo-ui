// @vitest-environment jsdom
import { act, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useElementWidth } from "./use-element-width";

let resizeCallback: ResizeObserverCallback | null = null;

class ResizeObserverStub {
  constructor(callback: ResizeObserverCallback) {
    resizeCallback = callback;
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function Probe({ fallback }: { fallback: number }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(ref, fallback);
  return (
    <div ref={ref} data-testid="probe">
      {width}
    </div>
  );
}

/** Draws the measured element only once there is something to show, like the run timelines. */
function LateProbe({ ready }: { ready: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(ref, 0);
  if (!ready) return <p data-testid="empty">{width}</p>;
  return (
    <div ref={ref} data-testid="probe">
      {width}
    </div>
  );
}

describe("useElementWidth", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resizeCallback = null;
  });

  it("returns the fallback until measured, then tracks the rounded width", () => {
    render(<Probe fallback={1200} />);
    const el = screen.getByTestId("probe");
    expect(el.textContent).toBe("1200");
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue({
      width: 843.4,
    } as DOMRect);
    act(() => {
      resizeCallback?.([], new ResizeObserverStub(() => {}) as unknown as ResizeObserver);
    });
    expect(el.textContent).toBe("843");
  });

  it("measures an element that mounts after the first render", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 512 } as DOMRect);
    const { rerender } = render(<LateProbe ready={false} />);
    expect(screen.getByTestId("empty").textContent).toBe("0");
    rerender(<LateProbe ready />);
    expect(screen.getByTestId("probe").textContent).toBe("512");
  });

  it("keeps the fallback when ResizeObserver is unavailable", () => {
    vi.unstubAllGlobals();
    const original = globalThis.ResizeObserver;
    // @ts-expect-error - simulating an environment without ResizeObserver
    delete globalThis.ResizeObserver;
    try {
      render(<Probe fallback={640} />);
      expect(screen.getByTestId("probe").textContent).toBe("640");
    } finally {
      if (original) globalThis.ResizeObserver = original;
    }
  });
});
