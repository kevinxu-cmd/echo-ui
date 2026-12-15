import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentVersionBadge, type AgentVersionItem } from "./agent-version-identity";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 10, 20);

function item(id: string, versionId: string, daysAgo: number, model: string): AgentVersionItem {
  return {
    id,
    name: "Contract Analyst",
    sourceDraftId: "d1",
    sourceVersionId: versionId,
    ownedByUser: true,
    publishedByName: "you",
    publishedAt: NOW - daysAgo * DAY,
    model,
    prompt: "",
    description: "",
    tags: [],
    tools: [],
    temperature: null,
    maxTokens: null,
    usage: 14,
    href: `#${id}`,
  };
}

const ITEMS = [
  item("a3", "ver-3", 2, "anthropic/claude-sonnet-5"),
  item("a2", "ver-2", 20, "anthropic/claude-sonnet-4.5"),
  item("a1", "ver-1", 45, "anthropic/claude-sonnet-4.5"),
];
const TITLES = [
  { id: "ver-3", title: "v3" },
  { id: "ver-2", title: "v2" },
  { id: "ver-1", title: "v1" },
];

const meta = {
  title: "Features/Agent/AgentVersionBadge",
  component: AgentVersionBadge,
  args: { item: ITEMS[0]!, items: ITEMS, versionTitles: TITLES, onShowOnly: () => {} },
  parameters: { docs: { story: { height: 320 } } },
} satisfies Meta<typeof AgentVersionBadge>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The v3 badge after a published agent's name; click it for every version of its draft. */
export const AfterTheName: Story = {
  render: (args) => (
    <div className="flex items-center gap-2">
      <span className="text-body font-medium text-[var(--text-primary)]">Contract Analyst</span>
      <AgentVersionBadge {...args} />
    </div>
  ),
};
