import type { Meta, StoryObj } from "@storybook/react-vite";

import { STORY_PUBLISHED_AGENT } from "~/components/agent/published-agent-story-fixtures";
import { ChatAgentSettings } from "./chat-agent-settings";

const meta = {
  title: "Features/Chat/ChatAgentSettings",
  component: ChatAgentSettings,
  args: {
    open: true,
    onDismiss: () => {},
    panelInset: { top: 16, right: 16, bottom: 16, left: 560 },
    agent: STORY_PUBLISHED_AGENT,
    lastEditedAt: Date.UTC(2026, 10, 13, 16, 2),
    onEdit: () => {},
  },
  // The sheet is fixed to the viewport, so it has no height of its own to size the preview by.
  parameters: { docs: { story: { height: 640 } } },
} satisfies Meta<typeof ChatAgentSettings>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The sheet that slides over a chat with the agent's settings, read-only, and Edit. */
export const Default: Story = {};
