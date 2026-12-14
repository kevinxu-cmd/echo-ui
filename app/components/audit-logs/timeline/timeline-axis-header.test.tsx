import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { LaneScale } from "~/utils/run-lanes";
import { TimelineAxisHeader } from "./timeline-axis-header";

// jsdom lays nothing out: give the axis a 360px width and every label a 70px one, and
// report sizes the moment an observer starts watching.
const AXIS_PX = 360;
const LABEL_PX = 70;

class ImmediateResizeObserver {
  constructor(private readonly callback: ResizeObserverCallback) {}
  observe() {
    this.callback([], this as unknown as ResizeObserver);
  }
  disconnect() {}
  unobserve() {}
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ImmediateResizeObserver);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: AXIS_PX } as DOMRect);
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(LABEL_PX);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SCALE: LaneScale = {
  segments: [{ fromMs: 0, toMs: 24_000, startPct: 0, endPct: 100, compressed: false }],
  startMs: 0,
  endMs: 24_000,
  totalMs: 24_000,
  waitingMs: 0,
  machineMs: 24_000,
};

const TICKS = [
  { ms: 10_000, pct: (10 / 24) * 100 },
  { ms: 20_000, pct: (20 / 24) * 100 },
];

describe("TimelineAxisHeader", () => {
  it("drops a tick whose label would run under the live run's Now pill", () => {
    render(<TimelineAxisHeader scale={SCALE} ticks={TICKS} inFlight />);
    expect(screen.getByText("10s")).toBeInTheDocument();
    // 20s sits at 300px; the pill takes the last 70px, so its label would sit under it.
    expect(screen.queryByText("20s")).not.toBeInTheDocument();
    expect(screen.getByText("Now")).toBeInTheDocument();
  });

  it("keeps every tick that clears the end label", () => {
    render(<TimelineAxisHeader scale={SCALE} ticks={TICKS.slice(0, 1)} />);
    expect(screen.getByText("10s")).toBeInTheDocument();
    expect(screen.getByText("24.0s")).toBeInTheDocument();
  });
});
