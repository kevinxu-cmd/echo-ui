import type { Meta, StoryObj } from "@storybook/react-vite";

import { ConnectionsCatalog } from "./connections-catalog";
import { STORY_CONNECTIONS } from "./tool-story-fixtures";

const meta = {
  title: "Features/Agent/ConnectionsCatalog",
  component: ConnectionsCatalog,
  args: { connections: STORY_CONNECTIONS, isOrgAdmin: true, pendingProvider: null, onConnect: () => {}, onDisconnect: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[880px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConnectionsCatalog>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The org's tool connections: connected ones, ones to connect, and ones the server is not set up for. */
export const Admin: Story = {};

/** Connecting Google Calendar. */
export const Connecting: Story = { args: { pendingProvider: "google_calendar" } };

/** Someone who is not an admin sees the catalog read-only. */
export const ReadOnly: Story = { args: { isOrgAdmin: false } };
