import type { Meta, StoryObj } from "@storybook/react-vite";

import { ChatTurnConfigStamp } from "./chat-turn-config-stamp";

const meta = {
  title: "Features/Chat/ChatTurnConfigStamp",
  component: ChatTurnConfigStamp,
  args: {
    stamp: {
      agentName: "Legal",
      modelLabel: "Gemini 3.1 Flash-Lite",
      dataroom: "whole",
      rerank: "standard",
    },
  },
} satisfies Meta<typeof ChatTurnConfigStamp>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The agent, the model, the whole dataroom, and standard rerank. */
export const Default: Story = {};

/** A custom dataroom selection with advanced rerank, on another agent and model. */
export const CustomDataroomAdvancedRerank: Story = {
  name: "Custom dataroom, advanced rerank",
  args: {
    stamp: {
      agentName: "Finance",
      modelLabel: "Claude Haiku 4.5",
      dataroom: "custom",
      rerank: "advanced",
    },
  },
};

/** With rerank off, the rerank segment is left out. */
export const RerankOff: Story = {
  args: {
    stamp: {
      agentName: "Legal",
      modelLabel: "Gemini 3.1 Flash-Lite",
      dataroom: "whole",
      rerank: "off",
    },
  },
};

/** With the dataroom off, both the dataroom and rerank segments are left out. */
export const DataroomOff: Story = {
  args: {
    stamp: {
      agentName: "Legal",
      modelLabel: "Gemini 3.1 Flash-Lite",
      dataroom: "off",
      rerank: "off",
    },
  },
};
