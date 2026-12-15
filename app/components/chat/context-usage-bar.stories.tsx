import type { Meta, StoryObj } from "@storybook/react-vite";

import { ContextUsageBar } from "./context-usage-bar";

const meta = {
  title: "Features/Chat/ContextUsageBar",
  component: ContextUsageBar,
  args: { usage: { used: 48_200, limit: 200_000, compacted: false } },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ContextUsageBar>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A quarter of the context window used. */
export const Default: Story = {};

/** Nearly full, after the conversation was compacted once. */
export const Compacted: Story = { args: { usage: { used: 181_500, limit: 200_000, compacted: true } } };
