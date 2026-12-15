import type { Meta, StoryObj } from "@storybook/react-vite";

import { SidebarPinnedList } from "./sidebar-pinned";

const meta = {
  title: "Features/Template/SidebarPinnedList",
  component: SidebarPinnedList,
  args: {
    pins: [
      { itemType: "agent", itemId: "agent-legal", title: "Contract Analyst" },
      { itemType: "workflow", itemId: "wf-1", title: "Invoice intake" },
      { itemType: "chat", itemId: "chat-9", title: "Renewal pricing questions" },
    ],
    activePath: "/workflow-library/wf-1",
    onUnpin: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-[248px] rounded-[12px] bg-[var(--bg-secondary)] p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SidebarPinnedList>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Pinned items in the sidebar; hover one to unpin it. */
export const Default: Story = {};
