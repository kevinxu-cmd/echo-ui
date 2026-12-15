import type { Meta, StoryObj } from "@storybook/react-vite";

import { STORY_AGENT_OPTIONS, STORY_GRAPH, STORY_TOOL_AGENTS } from "../workflow-story-fixtures";
import { PublishedGraph } from "./published-graph";

const meta = {
  title: "Features/Workflow/Published/PublishedGraph",
  component: PublishedGraph,
  args: {
    graph: STORY_GRAPH,
    toolCount: 2,
    agentOptions: STORY_AGENT_OPTIONS,
    toolAgents: STORY_TOOL_AGENTS,
    connectedProviders: ["gmail", "google_drive"],
  },
  decorators: [
    (Story) => (
      <div className="flex h-[480px] w-[880px] flex-col">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PublishedGraph>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A published workflow's graph, read-only, with its step and tool counts. */
export const Default: Story = {};
