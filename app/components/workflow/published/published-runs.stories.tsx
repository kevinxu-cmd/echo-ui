import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunSummary } from "~/lib/workflows.mappers";
import { PublishedRuns } from "./published-runs";

const NOW = Date.now();

function run(over: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "run-aaaa1111",
    workflowId: "wf-1",
    runNumber: 1,
    versionNumber: 3,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "webhook",
    input: null,
    nodeCount: 4,
    succeededCount: 4,
    failedCount: 0,
    durationMs: 41_000,
    totalTokens: 18_400,
    totalCost: 0.14,
    createdBy: "user-1",
    createdByName: "Ada Park",
    createdAt: NOW - 3_600_000,
    startedAt: NOW - 3_600_000,
    completedAt: NOW - 3_559_000,
    ...over,
  };
}

const RUNS: RunSummary[] = [
  run({ id: "run-cccc3333", runNumber: 3, status: "waiting", completedAt: null, durationMs: null }),
  run({ id: "run-bbbb2222", runNumber: 2, status: "failed", failedCount: 1, succeededCount: 2 }),
  run(),
];

const meta = {
  title: "Features/Workflow/PublishedRuns",
  component: PublishedRuns,
  decorators: [
    (Story) => (
      <div className="max-w-[1040px]">
        <Story />
      </div>
    ),
  ],
  args: {
    runs: RUNS,
    lifetimeTotal: RUNS.length,
    workflowCreatedAt: NOW - 30 * 86_400_000,
    currentUserId: "user-1",
    onOpenRun: () => {},
    onCancelRun: () => {},
    cancellingRunId: null,
    onRetryRun: () => {},
    retrying: false,
    onRunNow: () => {},
    runDisabled: false,
    running: false,
  },
} satisfies Meta<typeof PublishedRuns>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithRuns: Story = {};

/** Nothing has ever run: the page's shape is ghosted, with a Run now under it. */
export const NoRuns: Story = {
  args: { runs: [], lifetimeTotal: 0 },
};
