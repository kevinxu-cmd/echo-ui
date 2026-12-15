import type { Meta, StoryObj } from "@storybook/react-vite";

import { HomeStartGrid } from "./home-start-grid";
import { STORY_START_CARDS } from "./home-story-fixtures";

const meta = {
  title: "Features/Home/HomeStartGrid",
  component: HomeStartGrid,
  args: {
    agents: STORY_START_CARDS.agents,
    workflows: STORY_START_CARDS.workflows,
    agentTotal: 7,
    workflowTotal: 3,
    workflowStatuses: { "w-invoice": "waiting", "w-triage": "running", "w-digest": "idle" },
    onTogglePin: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-[960px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeStartGrid>;
export default meta;

type Story = StoryObj<typeof meta>;

/** One row of agents and one of workflows to start from, pinned first, each with a link to the rest. */
export const Default: Story = {};
