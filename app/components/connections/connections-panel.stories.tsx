import type { Meta, StoryObj } from "@storybook/react-vite";

import { STORY_CONNECTIONS } from "~/components/agent/tool-story-fixtures";
import { ConnectionsPanel } from "./connections-panel";

const meta = {
  title: "Features/Connections/ConnectionsPanel",
  component: ConnectionsPanel,
  args: { connections: STORY_CONNECTIONS, canManage: true },
  decorators: [
    (Story) => (
      <div className="flex h-[560px] w-[880px] flex-col">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConnectionsPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The Connections page's catalog, framed in its card. */
export const Default: Story = {};

/** Read-only, for someone who does not manage connections. */
export const ReadOnly: Story = { args: { canManage: false } };
