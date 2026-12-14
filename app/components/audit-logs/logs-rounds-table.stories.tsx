import type { Meta, StoryObj } from "@storybook/react-vite";

import type { LogRoundSummary } from "~/lib/audit-logs.types";
import { LogsRoundsTable } from "./logs-rounds-table";

const ROUNDS: LogRoundSummary[] = [
  { round: 0, userContent: "Where is my refund for order 8812?", state: "stable", alignmentScore: 91, latencyMs: 700 },
  { round: 1, userContent: "It has been two weeks.", state: "mildDrift", alignmentScore: 62, latencyMs: 820 },
  { round: 2, userContent: "Can you escalate this?", state: "stable", alignmentScore: 88, latencyMs: 640 },
];

const meta = {
  title: "Features/Logs/RoundsTable",
  component: LogsRoundsTable,
  decorators: [
    (Story) => (
      <div className="flex h-[420px] flex-col">
        <Story />
      </div>
    ),
  ],
  args: {
    rounds: ROUNDS,
    totalRounds: 12,
    selectedRound: null,
    onSelectRound: () => {},
    highlightedRound: null,
    onHighlightRound: () => {},
    hasMore: true,
    loadingMore: false,
    loadError: null,
    onLoadMore: () => {},
  },
} satisfies Meta<typeof LogsRoundsTable>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MoreToLoad: Story = {};

/** The next page failed: the error sits centred under the load-more button. */
export const LoadMoreFailed: Story = {
  args: { loadError: "Couldn't load more rounds. Try again." },
};
