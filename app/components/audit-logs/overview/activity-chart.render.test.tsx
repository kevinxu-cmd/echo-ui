import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { seriesColumns } from "~/utils/audit-logs-overview";
import { ActivityChart } from "./activity-chart";

const NOW = new Date(2026, 8, 4, 12, 0, 0).getTime();
const HOUR = 60 * 60 * 1000;

function columns(pairs: [number, number][], bucketMs = HOUR) {
  return seriesColumns({
    bucketMs,
    items: pairs.map(([succeeded, failed], index) => ({
      start: NOW + index * bucketMs,
      total: succeeded + failed,
      succeeded,
      failed,
      running: 0,
      waiting: 0,
      cancelled: 0,
      rejected: 0,
      pending: 0,
    })),
  }, "UTC");
}

function setup(pairs: [number, number][], bucketMs?: number) {
  return render(
    <ActivityChart columns={columns(pairs, bucketMs)} ariaLabel="Workflow runs over 4 hours" />,
  );
}

describe("ActivityChart", () => {
  it("draws every bucket, including the quiet ones", () => {
    setup([
      [4, 0],
      [0, 0],
      [2, 1],
    ]);
    expect(screen.getAllByLabelText(/runs?$/)).toHaveLength(3);
    expect(screen.getByLabelText(/: 0 runs$/)).toBeInTheDocument();
  });

  it("names the peak in the group's summary, not just the total", () => {
    setup([
      [1, 0],
      [8, 1],
    ]);
    const plot = screen.getByRole("group");
    expect(plot).toHaveAccessibleName(/10 runs in total/);
    expect(plot).toHaveAccessibleName(/peaking at 9/);
  });

  it("opens a column's breakdown on hover, value first", async () => {
    setup([
      [4, 2],
      [0, 0],
    ]);
    await userEvent.hover(screen.getByLabelText(/: 6 runs$/));
    expect(await screen.findByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("Succeeded")).toBeInTheDocument();
  });
});
