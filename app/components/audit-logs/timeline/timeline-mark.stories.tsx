import type { Meta, StoryObj } from "@storybook/react-vite";

import { TimelineMark } from "./timeline-mark";

const meta = {
  title: "Features/Logs/Timeline/TimelineMark",
  component: TimelineMark,
  args: { pct: 50, tone: "neutral", title: "Approved by Dana Whitfield" },
} satisfies Meta<typeof TimelineMark>;
export default meta;

type Story = StoryObj<typeof meta>;

/** One mark per tone on a track; hover a mark for the record it stands for. */
export const Tones: Story = {
  render: () => (
    <div className="relative h-4 w-[480px]">
      <span className="absolute inset-x-0 top-1/2 h-px bg-[var(--border-subtle)]" aria-hidden />
      <TimelineMark pct={20} tone="neutral" title="Approved by Dana Whitfield" className="top-[4.5px]" />
      <TimelineMark pct={50} tone="warn" title="Attempt 1 failed; retried" className="top-[4.5px]" />
      <TimelineMark pct={80} tone="error" title="Run cancelled by Sam Ortega" className="top-[4.5px]" />
    </div>
  ),
};
