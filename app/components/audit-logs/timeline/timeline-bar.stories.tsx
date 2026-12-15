import type { Meta, StoryObj } from "@storybook/react-vite";

import { runStatusChip } from "~/lib/workflow-view";
import { TimelineBar } from "./timeline-bar";

const meta = {
  title: "Features/Logs/Timeline/TimelineBar",
  component: TimelineBar,
  args: { leftPct: 10, widthPct: 60, chip: runStatusChip("succeeded") },
} satisfies Meta<typeof TimelineBar>;
export default meta;

type Story = StoryObj<typeof meta>;

const ROWS = [
  { label: "Succeeded", leftPct: 0, widthPct: 42, status: "succeeded" },
  { label: "Failed", leftPct: 18, widthPct: 30, status: "failed" },
  { label: "Running", leftPct: 30, widthPct: 55, status: "running", live: true },
  { label: "Waiting", leftPct: 40, widthPct: 48, status: "waiting", hatched: true },
  { label: "Very short", leftPct: 70, widthPct: 0.2, status: "succeeded" },
] as const;

/** A step's bar in each state: a waiting step is hatched, a running one gathers color at its leading edge. */
export const States: Story = {
  render: () => (
    <div className="flex w-[720px] flex-col gap-3">
      {ROWS.map((row) => (
        <div key={row.label} className="flex items-center gap-3">
          <span className="w-[84px] shrink-0 text-small text-[var(--text-muted)]">{row.label}</span>
          <span className="relative block h-7 flex-1">
            <TimelineBar
              leftPct={row.leftPct}
              widthPct={row.widthPct}
              chip={runStatusChip(row.status)}
              hatched={"hatched" in row}
              live={"live" in row}
            />
          </span>
        </div>
      ))}
    </div>
  ),
};
