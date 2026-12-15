import type { Meta, StoryObj } from "@storybook/react-vite";

import { agentRankRows, workflowRankRows } from "~/utils/audit-logs-overview";
import { OverviewRankedAgents, OverviewRankedWorkflows } from "./overview-ranked";
import { AGENT_STATS, ORG_RUNS, ROLLUPS, WINDOW, logStats } from "./overview-story-fixtures";

// The first agent drifts past the alarm, so the list has a problem to rank.
const AGENTS = [
  { id: "a-1", name: "Support Triage", stats: logStats({ totalChats: 20, totalRounds: 140, driftRounds: 52, stableRounds: 84, refusalRounds: 4, driftRate: 0.37, avgAlignmentScore: 48.5 }) },
  ...AGENT_STATS.slice(1),
];

const meta = {
  title: "Features/Logs/Overview/OverviewRanked",
  component: OverviewRankedWorkflows,
  args: { rows: workflowRankRows(ROLLUPS, ORG_RUNS), window: WINDOW },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OverviewRankedWorkflows>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Workflows ranked with the ones that need attention first, each with its run mix. */
export const Workflows: Story = {};

/** Chat agents ranked by drift. */
export const Agents: Story = {
  render: () => <OverviewRankedAgents rows={agentRankRows(AGENTS)} window={WINDOW} />,
};
