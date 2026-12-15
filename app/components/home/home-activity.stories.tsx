import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeActivity } from "./home-activity";
import { NOW, STORY_CONSOLE, STORY_WORKFLOWS } from "./home-story-fixtures";

const meta = {
  title: "Features/Home/HomeActivity",
  component: HomeActivity,
  args: { data: STORY_CONSOLE, workflows: STORY_WORKFLOWS, now: NOW, tzOffsetMinutes: 0 },
  parameters: { router: { initialEntries: ["/home?window=6h"] } },
  decorators: [
    (Story) => (
      <div className="w-[760px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeActivity>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The last six hours: runs per hour, then one lane per workflow with a bar for each run. */
export const Default: Story = {};

/** Nothing ran in the window. */
export const Quiet: Story = {
  args: { data: { ...STORY_CONSOLE, series: { bucketMs: 3_600_000, items: [] }, runs: { items: [], truncated: false } } },
};
