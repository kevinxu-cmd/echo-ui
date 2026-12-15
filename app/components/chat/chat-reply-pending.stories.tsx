import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatReplyPending } from "./chat-reply-pending";

const meta = {
  title: "Features/Chat/ChatReplyPending",
  component: ChatReplyPending,
  args: { thinkingLabel: "Thinking", waitingLabel: "Waiting for a reply" },
} satisfies Meta<typeof ChatReplyPending>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Once the model streams reasoning: the mark, the label, and the time elapsed. */
export const Thinking: Story = { args: { reasoning: "Comparing the two contracts' renewal terms." } };

/** Before anything arrives: the mark alone, named for screen readers. */
export const Waiting: Story = {};
