import type { Meta, StoryObj } from "@storybook/react-vite";

import { TimelineNowLine, TimelineNowPill } from "./timeline-now-marker";

const meta = {
  title: "Features/Logs/Timeline/TimelineNowMarker",
  component: TimelineNowPill,
} satisfies Meta<typeof TimelineNowPill>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The Now pill on the axis's right end, with the elapsed time, and the line it drops through the lanes. */
export const PillAndLine: Story = {
  render: () => (
    <div className="w-[480px]">
      <div className="relative h-6">
        <TimelineNowPill>12.4s</TimelineNowPill>
      </div>
      <div className="relative h-[96px] border-t border-solid border-[var(--border-subtle)]">
        <TimelineNowLine />
      </div>
    </div>
  ),
};
