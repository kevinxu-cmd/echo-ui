import type { Meta, StoryObj } from "@storybook/react-vite";

import { LogsChartPanel, LogsListChartPanel } from "./logs-chart-panel";
import { STORY_CHAT, STORY_ROUNDS } from "./logs-chart-story-fixtures";

const NOW = Date.UTC(2026, 8, 4);

const meta = {
  title: "Features/Logs/LogsChartPanel",
  component: LogsChartPanel,
  args: {
    chatTitle: STORY_CHAT.title,
    chatId: STORY_CHAT._id,
    session: {
      runId: "run-1",
      agent: STORY_CHAT.agent,
      model: "anthropic/claude-sonnet-5",
      startedAt: STORY_CHAT.startedAt,
      summary: { totalRounds: 8, avgAlignmentScore: 72.9, stableRounds: 5, driftRounds: 2, refusalRounds: 1 },
    },
    roundSummaries: STORY_ROUNDS,
    now: NOW,
    timeZone: "UTC",
  },
  decorators: [
    (Story) => (
      <div className="w-[880px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LogsChartPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The session header and alignment chart at the top of a chat's session view. */
export const Session: Story = {};

/** Above the chats table: the selected chat's session. */
export const ListPreview: Story = {
  render: () => <LogsListChartPanel chat={STORY_CHAT} roundSummaries={STORY_ROUNDS} loading={false} error={null} now={NOW} timeZone="UTC" />,
};

/** Loading the chat's rounds. */
export const ListLoading: Story = {
  render: () => <LogsListChartPanel chat={STORY_CHAT} roundSummaries={[]} loading error={null} now={NOW} timeZone="UTC" />,
};
