import type { Meta, StoryObj } from "@storybook/react-vite";

import { PublishedAgentPanels } from "./published-agent-panels";
import { STORY_PUBLISHED_AGENT } from "./published-agent-story-fixtures";

const meta = {
  title: "Features/Agent/PublishedAgentPanels",
  component: PublishedAgentPanels,
  args: { agent: STORY_PUBLISHED_AGENT },
  decorators: [
    (Story) => (
      <div className="w-[760px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PublishedAgentPanels>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A published chat agent's details: its prompt, model, sharing, and alignment anchors. */
export const ChatAgent: Story = {};

/** A tool agent has no alignment anchors, so that panel is left out. */
export const ToolAgent: Story = {
  args: { agent: { ...STORY_PUBLISHED_AGENT, name: "Inbox Assistant", tags: ["tool"], keywords: [], iconName: "Mail" } },
};
