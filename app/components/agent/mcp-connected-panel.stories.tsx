import type { Meta, StoryObj } from "@storybook/react-vite";

import { McpConnectedPanel } from "./mcp-connected-panel";
import { useMcpEnabledTools } from "./mcp-catalog";
import { STORY_ENABLED_TOOL_IDS, STORY_TOOL_ITEMS } from "./tool-story-fixtures";

function Panel({ enabled }: { enabled: string[] }) {
  const enabledState = useMcpEnabledTools(enabled);
  return <McpConnectedPanel items={STORY_TOOL_ITEMS} enabledState={enabledState} />;
}

const meta = {
  title: "Features/Agent/McpConnectedPanel",
  decorators: [
    (Story) => (
      <div className="w-[360px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The tools an agent has on, each with how many of its actions are enabled. */
export const Default: Story = { render: () => <Panel enabled={STORY_ENABLED_TOOL_IDS} /> };

/** No tools on yet. */
export const Empty: Story = { render: () => <Panel enabled={[]} /> };
