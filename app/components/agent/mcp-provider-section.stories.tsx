import type { Meta, StoryObj } from "@storybook/react-vite";

import { McpOtherIntegrationsHint, McpProviderSection } from "./mcp-provider-section";
import { useMcpEnabledTools } from "./mcp-catalog";
import { STORY_CONNECTIONS, STORY_ENABLED_TOOL_IDS, STORY_TOOL_ITEMS } from "./tool-story-fixtures";

const GOOGLE = STORY_CONNECTIONS.filter((c) => c.provider.startsWith("google_"));
const INTEGRATIONS = STORY_TOOL_ITEMS.filter((t) => t.group === "integration");

function Section({ isOrgAdmin = true }: { isOrgAdmin?: boolean }) {
  const enabledState = useMcpEnabledTools(STORY_ENABLED_TOOL_IDS);
  return (
    <div className="flex flex-col gap-3">
      <McpProviderSection
        connections={GOOGLE}
        integrationTools={INTEGRATIONS}
        enabledState={enabledState}
        isOrgAdmin={isOrgAdmin}
      />
      <McpOtherIntegrationsHint />
    </div>
  );
}

const meta = {
  title: "Features/Agent/McpProviderSection",
  decorators: [
    (Story) => (
      <div className="w-[880px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The Google integrations: a master switch per provider and a toggle per action. Calendar is not connected yet. */
export const Default: Story = { render: () => <Section /> };

/** Someone who cannot connect providers. */
export const NotAdmin: Story = { render: () => <Section isOrgAdmin={false} /> };
