import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { VizSegment } from "~/utils/audit-logs-overview";
import { DistributionStrip, Gauge, Meter, MicroBars } from "./micro-viz";

const SEGMENTS: VizSegment[] = [
  { key: "failed", label: "Failed", count: 2, color: "var(--accent-red)" },
  { key: "waiting", label: "Waiting", count: 0, color: "var(--accent-yellow)", hatched: true },
  { key: "succeeded", label: "Succeeded", count: 8, color: "var(--accent-green)" },
];

describe("MicroBars", () => {
  function bars(container: HTMLElement) {
    return [...(container.firstElementChild?.children ?? [])] as HTMLElement[];
  }

  it("draws only the bands that have a count, each named on hover", async () => {
    const user = userEvent.setup();
    const { container } = render(<MicroBars segments={SEGMENTS} ariaLabel="Runs by status" />);
    const drawn = bars(container);
    expect(drawn).toHaveLength(2);
    await user.hover(drawn[0]);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Failed: 2");
    await user.hover(drawn[1]);
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Succeeded: 8");
  });

  it("scales bars against the biggest band, not the total", () => {
    const { container } = render(<MicroBars segments={SEGMENTS} height={20} />);
    const drawn = bars(container);
    expect(drawn[1].style.height).toBe("20px");
    expect(drawn[0].style.height).toBe("5px");
  });

  it("keeps a tiny band visible rather than letting it collapse", () => {
    const { container } = render(
      <MicroBars
        segments={[
          { key: "failed", label: "Failed", count: 1, color: "red" },
          { key: "succeeded", label: "Succeeded", count: 999, color: "green" },
        ]}
        height={20}
      />,
    );
    const [failed] = bars(container);
    expect(failed.style.height).toBe("3px");
  });

  it("survives a set of segments that are all zero", () => {
    const { container } = render(
      <MicroBars segments={[{ key: "a", label: "A", count: 0, color: "red" }]} />,
    );
    expect(bars(container)).toHaveLength(0);
  });
});

describe("Meter", () => {
  it("fills to the ratio", () => {
    const { container } = render(<Meter ratio={0.9} color="var(--accent-green)" />);
    const fill = container.querySelector("span > span") as HTMLElement;
    expect(fill.style.width).toBe("90%");
  });

  it("clamps a ratio that overshoots or goes negative", () => {
    const { container: over } = render(<Meter ratio={1.4} color="red" />);
    expect((over.querySelector("span > span") as HTMLElement).style.width).toBe("100%");
    const { container: under } = render(<Meter ratio={-0.2} color="red" />);
    expect((under.querySelector("span > span") as HTMLElement).style.width).toBe("0%");
  });

  it("treats a non-finite ratio as empty rather than crashing", () => {
    const { container } = render(<Meter ratio={Number.NaN} color="red" />);
    expect((container.querySelector("span > span") as HTMLElement).style.width).toBe("0%");
  });
});

describe("Gauge", () => {
  it("sweeps the arc to the ratio", () => {
    const { container } = render(<Gauge ratio={0.5} color="var(--accent-green)" width={48} />);
    const paths = container.querySelectorAll("path");
    expect(paths).toHaveLength(2);
    const sweep = Number(paths[1].getAttribute("stroke-dasharray")?.split(" ")[0]);
    expect(Number(paths[1].getAttribute("stroke-dashoffset"))).toBeCloseTo(sweep * 0.5, 5);
  });

  it("draws no value arc at zero, so nothing reads as a small value", () => {
    const { container } = render(<Gauge ratio={0} color="red" />);
    expect(container.querySelectorAll("path")).toHaveLength(1);
  });

  it("clamps a ratio that overshoots or goes negative", () => {
    const { container: over } = render(<Gauge ratio={1.4} color="red" />);
    expect(Number(over.querySelector("path:nth-of-type(2)")?.getAttribute("stroke-dashoffset"))).toBe(0);
    const { container: under } = render(<Gauge ratio={-0.2} color="red" />);
    expect(under.querySelectorAll("path")).toHaveLength(1);
  });

  it("treats a non-finite ratio as empty rather than crashing", () => {
    const { container } = render(<Gauge ratio={Number.NaN} color="red" />);
    expect(container.querySelectorAll("path")).toHaveLength(1);
  });
});

describe("DistributionStrip", () => {
  function bars(container: HTMLElement) {
    return [...container.querySelectorAll<HTMLElement>("span > span")];
  }

  it("puts the fastest runs on the left and the slowest on the right", () => {
    const { container } = render(<DistributionStrip values={[100, 10000]} />);
    const heights = bars(container).map((bar) => parseFloat(bar.style.height));
    expect(heights[0]).toBeGreaterThan(1);
    expect(heights.at(-1)).toBeGreaterThan(1);
    expect(heights.slice(1, -1).every((h) => h === 1)).toBe(true);
  });

  it("scales the bins to the fullest one", () => {
    const { container } = render(
      <DistributionStrip values={[100, 100, 100, 100, 10000]} height={20} />,
    );
    const heights = bars(container).map((bar) => parseFloat(bar.style.height));
    expect(Math.max(...heights)).toBe(20);
  });

  it("centres identical durations rather than dividing by a zero span", () => {
    const { container } = render(<DistributionStrip values={[500, 500, 500]} />);
    const heights = bars(container).map((bar) => parseFloat(bar.style.height));
    expect(heights[Math.floor(heights.length / 2)]).toBeGreaterThan(1);
    expect(heights.filter((h) => h > 1)).toHaveLength(1);
  });

  it("drops values a log scale cannot place", () => {
    const { container } = render(
      <DistributionStrip values={[0, -5, Number.NaN, Number.POSITIVE_INFINITY, 200]} />,
    );
    const heights = bars(container).map((bar) => parseFloat(bar.style.height));
    expect(heights.filter((h) => h > 1)).toHaveLength(1);
  });
});
