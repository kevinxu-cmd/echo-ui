import type { Meta, StoryObj } from "@storybook/react-vite";

import { TimelineAxisHeader } from "./timeline-axis-header";
import { SCALE, TICKS } from "./timeline-story-fixtures";

const meta = {
  title: "Features/Logs/Timeline/TimelineAxisHeader",
  component: TimelineAxisHeader,
  args: { scale: SCALE, ticks: TICKS },
  decorators: [
    (Story) => (
      <div className="w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TimelineAxisHeader>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Tick readings and the total; the hatched stretch is the wait the axis compressed. */
export const Default: Story = {};

/** With records the audit captured, marked on the axis by tone. */
export const WithMarks: Story = {
  args: {
    marks: [
      { id: "a", pct: 14, tone: "warn", title: "Attempt 1 failed" },
      { id: "b", pct: 62, tone: "neutral", title: "Approved by Dana Whitfield" },
    ],
  },
};

/** While the run is still going, a Now pill takes the total's place. */
export const InFlight: Story = { args: { inFlight: true } };
