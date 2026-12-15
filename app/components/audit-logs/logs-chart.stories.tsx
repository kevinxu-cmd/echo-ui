import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { LogsChart, LogsChartSeriesLegend, LogsChartStateLegend } from "./logs-chart";
import { STORY_ROUNDS } from "./logs-chart-story-fixtures";

function Chart() {
  const [selected, setSelected] = useState<number | null>(5);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <LogsChartSeriesLegend />
        <LogsChartStateLegend />
      </div>
      <LogsChart rounds={STORY_ROUNDS} selectedRound={selected} onSelectRound={setSelected} />
    </div>
  );
}

const meta = {
  title: "Features/Logs/LogsChart",
  component: LogsChart,
  args: { rounds: STORY_ROUNDS },
  decorators: [
    (Story) => (
      <div className="w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LogsChart>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A session's alignment score per round, a dot in each round's state color; hover a round for its prompt. */
export const Default: Story = { render: () => <Chart /> };

/** The last round is still being scored. */
export const ScoringPending: Story = {
  args: { rounds: [...STORY_ROUNDS.slice(0, 7), { round: 7, userContent: "Thanks.", scoringPending: true }] },
};
