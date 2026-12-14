// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { usePoll } from "./use-poll";

const onTick = vi.fn();

function Probe() {
  usePoll(10_000, onTick);
  return null;
}

beforeEach(() => {
  vi.useFakeTimers();
  onTick.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("usePoll", () => {
  it("ticks once per interval", () => {
    render(<Probe />);
    act(() => vi.advanceTimersByTime(30_000));
    expect(onTick).toHaveBeenCalledTimes(3);
  });

  it("waits while hidden and catches up immediately when the tab becomes visible", () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    render(<Probe />);
    act(() => vi.advanceTimersByTime(30_000));
    expect(onTick).not.toHaveBeenCalled();

    hidden.mockReturnValue(false);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(onTick).toHaveBeenCalledTimes(1);
  });
});
