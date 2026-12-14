// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ContextUsageBar } from "./context-usage-bar";

describe("ContextUsageBar", () => {
  it.each([
    ["no usage yet", null],
    ["unknown window", { used: 1200, limit: null, compacted: false }],
    ["zero window", { used: 10, limit: 0, compacted: false }],
  ])("renders nothing for %s", (_name, usage) => {
    const { container } = render(<ContextUsageBar usage={usage} />);
    expect(container).toBeEmptyDOMElement();
  });

  it.each([
    [48_000, 96_000, "50%", "48000"],
    [200_000, 96_000, "100%", "96000"],
    [10, 1_048_576, "1%", "10"],
  ])("fills %i of %i to %s without overflowing the track", (used, limit, width, now) => {
    const { container } = render(<ContextUsageBar usage={{ used, limit, compacted: false }} />);
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", now);
    expect((container.querySelector('[role="progressbar"] > div') as HTMLElement).style.width).toBe(width);
  });
});
