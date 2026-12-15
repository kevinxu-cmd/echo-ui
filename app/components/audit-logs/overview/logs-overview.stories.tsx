import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";

import type { OrgRunStats, RunSeries, WorkflowRunRollup } from "~/lib/workflows.mappers";
import { resolveOverviewWindow } from "~/utils/audit-logs-overview";

import { LogsOverview, type LogsOverviewProps } from "./logs-overview";
import {
  AGENT_STATS,
  HEALTHY_ROLLUPS,
  NOW,
  ORG_RUNS,
  PRIORITY_ITEMS,
  ROLLUPS,
  RUN_SERIES,
  RUN_STATS,
  SEARCH,
  WAITING_RUNS,
  WINDOW,
  logStats,
} from "./overview-story-fixtures";
import { PeriodControl } from "./period-control";

const withPage: Decorator = (Story) => (
  <div className="flex h-[900px] min-h-0 flex-col">
    <Story />
  </div>
);

const PRIOR_PERIOD = {
  stats: {
    ...RUN_STATS,
    total: 38,
    succeeded: 20,
    failed: 15,
    medianDurationMs: 34_100,
  } as OrgRunStats,
  rollups: null,
  chatStats: logStats({ totalChats: 37, totalRounds: 280, avgAlignmentScore: 68.9 }),
};

const BASE = {
  window: WINDOW,
  now: NOW,
  timeZone: "UTC",
  search: SEARCH,
  runStats: RUN_STATS,
  priorPeriod: PRIOR_PERIOD as LogsOverviewProps["priorPeriod"],
  rollups: ROLLUPS,
  attentionRollups: ROLLUPS as WorkflowRunRollup[] | null,
  periodControl: <PeriodControl search={SEARCH} window={WINDOW} now={NOW} />,
  orgRuns: ORG_RUNS,
  runSeries: RUN_SERIES as RunSeries | null,
  waitingRuns: WAITING_RUNS,
  chatStats: logStats(),
  agentStats: AGENT_STATS,
  priorityItems: PRIORITY_ITEMS,
  everActive: true as boolean | null,
};

const NOTHING = {
  ...BASE,
  runStats: { ...RUN_STATS, total: 0, succeeded: 0, failed: 0, running: 0, waiting: 0 },
  rollups: [],
  attentionRollups: [],
  orgRuns: [],
  runSeries: null,
  waitingRuns: [],
  priorityItems: [],
  chatStats: logStats({ totalChats: 0, totalRounds: 0, driftRounds: 0, stableRounds: 0, refusalRounds: 0 }),
  agentStats: [],
};

const meta = {
  title: "Features/Logs/Overview",
  component: LogsOverview,
  decorators: [withPage],
  parameters: {
    layout: "fullscreen",
    router: { initialEntries: [`/audit-logs?${SEARCH.toString()}`] },
  },
  argTypes: {
    rollups: { control: false },
    attentionRollups: { control: false },
    periodControl: { control: false },
    orgRuns: { control: false },
    waitingRuns: { control: false },
    agentStats: { control: false },
    priorityItems: { control: false },
    search: { control: false },
  },
} satisfies Meta<typeof LogsOverview>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A week with runs waiting, workflows failing, and chats flagged, so the line of what needs attention comes first. */
export const Attention: Story = { args: BASE };

/** Only failing workflows need attention, so the line names only them. */
export const PartialAttention: Story = {
  args: { ...BASE, waitingRuns: [], priorityItems: [] },
};

/** Nothing needs attention, so the line is left out. */
export const AllClear: Story = {
  args: {
    ...BASE,
    waitingRuns: [],
    priorityItems: [],
    rollups: HEALTHY_ROLLUPS,
    attentionRollups: HEALTHY_ROLLUPS,
  },
};

/** No runs or chats in the chosen period, with links to wider periods. */
export const EmptyPeriod: Story = { args: { ...NOTHING, everActive: true } };

/** A workspace with no runs or chats yet. */
export const EmptyEver: Story = { args: { ...NOTHING, everActive: false } };

/** The period has more runs than the page loaded, so the median duration tile leaves out its distribution, which would cover only some of them. */
export const PartialPage: Story = {
  args: { ...BASE, runStats: { ...RUN_STATS, total: 312 } },
};

/** A two-hour period, charted in five-minute buckets. */
export const ShortRange: Story = {
  args: {
    ...BASE,
    window: resolveOverviewWindow(new URLSearchParams("range=2h"), NOW),
    search: new URLSearchParams("range=2h"),
    runSeries: {
      bucketMs: 5 * 60_000,
      items: Array.from({ length: 24 }, (_, index) => {
        const succeeded = [2, 3, 1, 0, 0, 4, 5, 3, 2, 0, 1, 6][index % 12];
        const failed = index === 17 || index === 18 ? 2 : 0;
        return {
          start: NOW - (24 - index) * 5 * 60_000,
          total: succeeded + failed,
          succeeded,
          failed,
          running: 0,
          waiting: 0,
          cancelled: 0,
          rejected: 0,
          pending: 0,
        };
      }),
    },
  },
};

/** Without run counts over time, the status card shows its mix bar alone. */
export const NoSeriesEndpoint: Story = { name: "Without the run chart", args: { ...BASE, runSeries: null } };
