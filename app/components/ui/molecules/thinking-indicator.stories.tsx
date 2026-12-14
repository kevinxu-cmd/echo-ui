import type { Meta, StoryObj } from "@storybook/react-vite";
import { ThinkingIndicator } from "./thinking-indicator";

const meta = {
  title: "Molecules/ThinkingIndicator",
  component: ThinkingIndicator,
  argTypes: {
    label: { control: "text" },
    paused: { control: "boolean" },
  },
} satisfies Meta<typeof ThinkingIndicator>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The default label. */
export const Default: Story = {};

/** `label` says what the model is doing. */
export const CustomLabel: Story = {
  args: { label: "evaluating..." },
};

/** `paused` freezes the mark. */
export const Paused: Story = {
  args: { paused: true },
};

/** Below a message in a chat, while the reply is on its way. */
export const InChatContext: Story = {
  name: "In chat context",
  render: () => (
    <div className="flex w-[420px] max-w-full flex-col gap-3">
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl bg-[var(--bg-tertiary)] px-4 py-2 text-[var(--text-primary)]">
          <p className="text-paragraph leading-relaxed">Summarize the Q2 dataroom for me.</p>
        </div>
      </div>
      <div className="flex justify-start">
        <ThinkingIndicator className="py-2" />
      </div>
    </div>
  ),
};
