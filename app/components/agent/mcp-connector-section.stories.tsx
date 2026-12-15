import type { Meta, StoryObj } from "@storybook/react-vite";

import { McpConnectorSection } from "./mcp-connector-section";
import { buildConnectorProviders, useMcpEnabledTools } from "./mcp-catalog";
import { STORY_ENABLED_TOOL_IDS, STORY_TOOL_ITEMS } from "./tool-story-fixtures";

const PROVIDERS = buildConnectorProviders(STORY_TOOL_ITEMS);

function Section({ presentational = false }: { presentational?: boolean }) {
  const enabledState = useMcpEnabledTools(STORY_ENABLED_TOOL_IDS);
  return <McpConnectorSection providers={PROVIDERS} enabledState={enabledState} presentational={presentational} />;
}

const meta = {
  title: "Features/Agent/McpConnectorSection",
  decorators: [
    (Story) => (
      <div className="w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** One card per connector provider; switch a provider or its actions on and off. */
export const Default: Story = { render: () => <Section /> };

/** On a published agent's page: what is on, with no switches. */
export const Presentational: Story = { render: () => <Section presentational /> };
