import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentComposer, type AgentComposerVariant } from "./agent-composer";

function Composer({ variant, initial = "", busy = false }: { variant: AgentComposerVariant; initial?: string; busy?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <AgentComposer
      variant={variant}
      value={value}
      onChange={setValue}
      onSubmit={(event) => event.preventDefault()}
      busy={busy}
    />
  );
}

const meta = {
  title: "Features/Chat/AgentComposer",
  component: AgentComposer,
  args: { variant: "tester", value: "", onChange: () => {}, onSubmit: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AgentComposer>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The prompt builder's composer: describe the agent you want. */
export const PromptBuilder: Story = { render: () => <Composer variant="prompt-builder" /> };

/** The tester's composer, while a reply streams. */
export const Tester: Story = {
  render: () => <Composer variant="tester" initial="What is the liability cap in the Northwind MSA?" busy />,
};
