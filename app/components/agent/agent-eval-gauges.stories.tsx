import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentEvalHalfGauge, AgentEvalScoresCluster } from "./agent-eval-gauges";

const meta = {
  title: "Features/Agent/AgentEvalGauges",
  component: AgentEvalScoresCluster,
  args: { scores: [86, 72, 54] },
  argTypes: {
    scores: { control: "object" },
    labelledBy: { control: false },
  },
} satisfies Meta<typeof AgentEvalScoresCluster>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A prompt's three eval scores, as the Evals step of the agent builder shows
 * them: Clarity & Structure, Linguistic Quality, and Fairness, each with its
 * share of the overall score.
 */
export const Default: Story = {
  render: () => (
    <div className="w-[320px]">
      <AgentEvalScoresCluster scores={[86, 72, 54]} />
    </div>
  ),
};

/** With `compact`, the gauges are smaller and leave out the weights, to fit in a dense row. */
export const Compact: Story = {
  render: () => (
    <div className="w-[320px] rounded-[10px] border border-solid border-[var(--border-subtle)] p-2">
      <AgentEvalScoresCluster scores={[86, 72, 54]} compact />
    </div>
  ),
};

/** A gauge is green from 80, yellow from 60, and red below that. */
export const ColorThresholds: Story = {
  name: "Score colors",
  render: () => (
    <div className="flex items-end gap-6">
      {[100, 80, 79, 60, 59, 20].map((value) => (
        <div key={value} className="flex flex-col items-center gap-1">
          <AgentEvalHalfGauge value={value} />
          <span className="text-small tabular-nums text-[var(--text-secondary)]">{value}</span>
        </div>
      ))}
    </div>
  ),
};

/** `width` and `height` size a single gauge. The cluster draws them at 64 by 38, or 48 by 34 when compact. */
export const SizeRange: Story = {
  name: "Sizes",
  render: () => (
    <div className="flex items-end gap-6">
      {(
        [
          [40, 26],
          [48, 34],
          [64, 38],
          [96, 56],
        ] as const
      ).map(([width, height]) => (
        <div key={width} className="flex flex-col items-center gap-1">
          <AgentEvalHalfGauge value={74} width={width} height={height} />
          <span className="text-small tabular-nums text-[var(--text-secondary)]">
            {width} × {height}
          </span>
        </div>
      ))}
    </div>
  ),
};

// Edge cases for the Storybook canvas; the docs cover them in the component's
// summary. Values outside 0 to 100 clamp rather than overdraw the arc.
export const ClampsOutOfRange: Story = {
  tags: ["!docs"],
  render: () => (
    <div className="flex items-end gap-6">
      {[-40, 0, 140].map((value) => (
        <div key={value} className="flex flex-col items-center gap-1">
          <AgentEvalHalfGauge value={value} />
          <span className="text-small tabular-nums text-[var(--text-secondary)]">{value}</span>
        </div>
      ))}
    </div>
  ),
};

// A missing score reads as 0 rather than blanking the gauge.
export const PartialScores: Story = {
  tags: ["!docs"],
  args: { scores: [91] },
  render: (args) => (
    <div className="w-[320px]">
      <AgentEvalScoresCluster {...args} />
    </div>
  ),
};
