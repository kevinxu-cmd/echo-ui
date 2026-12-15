import type { Meta, StoryObj } from "@storybook/react-vite";
import { Copy, Pencil, Share2, Trash2 } from "lucide-react";

import { LibraryRowMenu } from "./library-row-menu";

const meta = {
  title: "Features/Library/LibraryRowMenu",
  component: LibraryRowMenu,
  args: {
    label: "Actions for Contract Analyst",
    items: [
      { icon: Pencil, label: "Edit", onClick: () => {} },
      { icon: Copy, label: "Duplicate", onClick: () => {} },
      { icon: Share2, label: "Share", onClick: () => {}, disabled: true },
      { icon: Trash2, label: "Delete", onClick: () => {}, danger: true },
    ],
  },
  parameters: { docs: { story: { height: 220 } } },
} satisfies Meta<typeof LibraryRowMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The ... button on a library row; click it for the actions, with Delete set apart in red. */
export const InARow: Story = {
  render: (args) => (
    <div className="flex w-[420px] items-center justify-between rounded-[10px] border border-solid border-[var(--border-subtle)] px-3 py-2">
      <span className="text-body font-medium text-[var(--text-primary)]">Contract Analyst</span>
      <LibraryRowMenu {...args} />
    </div>
  ),
};
