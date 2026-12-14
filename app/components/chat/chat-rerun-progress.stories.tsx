import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatRerunProgress } from "./chat-rerun-progress";

const meta = {
  title: "Features/Chat/ChatRerunProgress",
  component: ChatRerunProgress,
  args: {
    current: 3,
    total: 6,
    onStop: () => {},
  },
} satisfies Meta<typeof ChatRerunProgress>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Halfway through a six-turn replay, with Stop at the right. */
export const MidReplay: Story = { name: "Mid-replay" };

/** The first turn is sent, before any answer has arrived. */
export const JustStarted: Story = {
  args: { current: 1, total: 6 },
};

/** The final turn of a long replay. */
export const LastTurn: Story = {
  args: { current: 12, total: 12 },
};
