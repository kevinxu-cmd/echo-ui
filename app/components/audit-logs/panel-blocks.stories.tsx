import type { Meta, StoryObj } from "@storybook/react-vite";

import { ClampedText, Fact, FactList, MonoBlock, PanelEmptyLine, PanelHero, PanelQuote } from "./panel-blocks";

const meta = {
  title: "Features/Logs/PanelBlocks",
  component: Fact,
  args: { label: "Model", value: "claude-sonnet-5" },
  decorators: [
    (Story) => (
      <div className="flex w-[400px] flex-col gap-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Fact>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The pieces a detail panel is built from, top to bottom as a step's panel uses them. */
export const Together: Story = {
  render: () => (
    <>
      <PanelHero label="Alignment score" value="0.82" color="var(--accent-green)">
        Steady across the last 12 turns.
      </PanelHero>
      <FactList>
        <Fact label="Model" value="claude-sonnet-5" />
        <Fact label="Duration" value="4.2s" />
        <Fact label="Tokens" value="1,558" title="1,240 in, 318 out" />
      </FactList>
      <PanelQuote color="var(--accent-dark-yellow)">Within the 30-day refund window.</PanelQuote>
      <ClampedText
        clampLines={3}
        text="The customer reports the package arrived damaged and asks for a refund. The order shipped on September 2 and was delivered on September 5, so it falls inside the 30-day window. The policy allows a full refund without a return for items under $200."
      />
      <MonoBlock value={'{\n  "verdict": "refund",\n  "confidence": 0.82\n}'} />
      <MonoBlock tone="danger" value="TimeoutError: the agent did not answer in 60s" />
      <PanelEmptyLine>No tool calls in this step.</PanelEmptyLine>
    </>
  ),
};
