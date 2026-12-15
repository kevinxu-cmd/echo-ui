import type { Meta, StoryObj } from "@storybook/react-vite";

import { TimelineGrid } from "./timeline-grid";
import { SCALE, TICKS } from "./timeline-story-fixtures";

const meta = {
  title: "Features/Logs/Timeline/TimelineGrid",
  component: TimelineGrid,
  args: { scale: SCALE, ticks: TICKS },
  decorators: [
    (Story) => (
      <div className="relative h-[160px] w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TimelineGrid>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The gridlines behind the lanes, one per tick, with the compressed wait hatched. */
export const Default: Story = {};
