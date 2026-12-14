import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatRerunMenu } from "./chat-rerun-menu";

const meta = {
  title: "Features/Chat/ChatRerunMenu",
  component: ChatRerunMenu,
  args: {
    agents: [
      { id: "finance", name: "Finance", iconName: "TrendingUp", color: "#2563eb" },
      { id: "legal", name: "Legal", iconName: "Scale", color: "#0d9488" },
      { id: "marketing", name: "Marketing", iconName: "Megaphone", color: "#db2777" },
      { id: "bare", name: "Bare Agent", iconName: null, color: null },
    ],
    conversationTurns: 6,
    onPick: () => {},
  },
} satisfies Meta<typeof ChatRerunMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

// Open on mount, for the Storybook canvas (the house convention for portal
// components). The docs leave it out: a menu that opens on mount pulls the
// reader's focus into its preview and scrolls the page. The docs show each
// state closed instead, with room to open it.
export const Open: Story = {
  tags: ["!docs"],
  args: { defaultOpen: true },
};

/**
 * Click Rerun in to see the menu: the scope switch, This prompt or
 * Conversation, above the ready agents. An agent without an icon gets the
 * fallback glyph.
 */
export const Closed: Story = {
  name: "Default",
  parameters: { docs: { story: { height: 288 } } },
};

/** Opens on the Conversation scope, where every agent row states how many turns the replay sends. */
export const ConversationScope: Story = {
  name: "Conversation scope",
  parameters: { docs: { story: { height: 288 } } },
  args: { defaultScope: "conversation" },
};

/** A single-turn thread makes both scopes the same, so the menu has no scope switch. */
export const SingleTurnThread: Story = {
  name: "Single-turn thread",
  parameters: { docs: { story: { height: 240 } } },
  args: { conversationTurns: 1 },
};

/** With no ready agents, the menu still opens and says so. */
export const NoReadyAgents: Story = {
  name: "No ready agents",
  parameters: { docs: { story: { height: 168 } } },
  args: { agents: [] },
};

/**
 * An organization with a full library: the list stops at ten rows and
 * scrolls, instead of running off the top and bottom of the viewport.
 */
export const ManyAgents: Story = {
  name: "Many agents",
  parameters: { docs: { story: { height: 520 } } },
  args: {
    agents: [
      "Operations",
      "Legal",
      "Advice Answerer",
      "Catalog Answerer",
      "Engineer",
      "Executive",
      "Finance",
      "Healthcare",
      "Intent Router",
      "Policy Answerer",
      "Price Watcher",
      "Product",
      "Sales",
      "Site Surveyor",
      "Sync Reporter",
      "Writer",
    ].map((name) => ({ id: name.toLowerCase().replace(/ /g, "-"), name, iconName: null, color: null })),
  },
};
