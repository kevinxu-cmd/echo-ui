import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeRail } from "./home-rail";
import { NOW, STORY_CONSOLE, STORY_WORKFLOWS } from "./home-story-fixtures";

const meta = {
  title: "Features/Home/HomeRail",
  component: HomeRail,
  args: {
    data: STORY_CONSOLE,
    workflows: STORY_WORKFLOWS,
    now: NOW,
    tzOffsetMinutes: 0,
    showQuickActions: true,
    firstReadyAgentId: "a-contract",
  },
  decorators: [
    (Story) => (
      <div className="w-[320px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeRail>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The home page's side rail: the workspace, today's runs, automations, and quick actions. */
export const Default: Story = {};
