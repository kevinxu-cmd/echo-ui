import type { Meta, StoryObj } from "@storybook/react-vite";

import { GenerateButton } from "./generate-button";

const meta = {
  title: "Molecules/GenerateButton",
  component: GenerateButton,
  args: {
    label: "Generate description",
    loadingLabel: "Generating…",
    onGenerate: () => {},
  },
} satisfies Meta<typeof GenerateButton>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

export const Loading: Story = {
  args: { loading: true },
};

export const Unavailable: Story = {
  args: { disabledReason: "Add a prompt first." },
};

// How it is meant to be placed: inside the field it fills, bottom-right, with
// the textarea padded so text never runs underneath it.
export const InsideATextarea: Story = {
  render: (args) => (
    <div className="relative w-[420px]">
      <textarea
        rows={2}
        aria-label="Description"
        placeholder="What does this agent do?"
        className="block w-full resize-none rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] py-2 pl-3 pr-9 text-small leading-[18px] text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus:border-[var(--border-default)] focus:outline-none"
      />
      <GenerateButton {...args} className="absolute bottom-1.5 right-1.5" />
    </div>
  ),
};
