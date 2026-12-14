import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListX } from "lucide-react";

import {
  RUNS_WORKFLOW_ROW_MIN_WIDTH_CLASS,
  useRunsWorkflowColumns,
} from "~/components/runs/runs-workflow-columns";
import { Button } from "~/components/ui/atoms/button";
import { DataTable, type TableSort } from "~/components/ui/organisms/data-table";
import type { RunsWorkflowRow } from "~/components/runs/runs-live";

const NOW = Date.parse("2026-09-17T14:30:00.000Z");

function rollup(
  partial: Partial<RunsWorkflowRow> & Pick<RunsWorkflowRow, "workflowId" | "workflowName">,
): RunsWorkflowRow {
  return {
    workflowOpenable: true,
    unavailable: false,
    total: 0,
    succeeded: 0,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    lastRunAt: NOW - 14 * 60_000,
    lastRunStatus: "succeeded",
    medianDurationMs: 2704,
    ...partial,
  };
}

const ROWS: RunsWorkflowRow[] = [
  rollup({
    workflowId: "11111111-1111-4111-8111-1111111111ab",
    workflowName: "Price & Stock Watch",
    total: 54,
    succeeded: 48,
    failed: 4,
    running: 2,
    lastRunStatus: "running",
    medianDurationMs: 1250,
  }),
  rollup({
    workflowId: "22222222-2222-4222-8222-2222222222cd",
    workflowName: "Support escalation",
    total: 12,
    succeeded: 11,
    waiting: 1,
    lastRunAt: NOW - 3 * 3_600_000,
    lastRunStatus: "waiting",
    medianDurationMs: 42_000,
  }),
  rollup({
    workflowId: "33333333-3333-4333-8333-3333333333ef",
    workflowName: "Nightly reconcile",
    total: 6,
    succeeded: 1,
    failed: 5,
    lastRunAt: NOW - 26 * 3_600_000,
    lastRunStatus: "failed",
    medianDurationMs: 310,
  }),
  rollup({
    workflowId: "44444444-4444-4444-8444-4444444444aa",
    workflowName: "Invoice triage",
    total: 3,
    pending: 3,
    lastRunAt: NOW - 40 * 3_600_000,
    lastRunStatus: "pending",
    medianDurationMs: null,
  }),
];

function WorkflowTable({ rows }: { rows: RunsWorkflowRow[] }) {
  const columns = useRunsWorkflowColumns();
  const [sort, setSort] = useState<TableSort | null>(null);
  return (
    <div className="p-6">
      <DataTable
        rows={rows}
        rowKey={(rollup) => rollup.workflowId}
        columns={columns}
        ariaLabel="Workflows by run activity"
        container="card"
        selectable={false}
        sort={sort}
        onSortChange={setSort}
        rowMinWidthClass={RUNS_WORKFLOW_ROW_MIN_WIDTH_CLASS}
        activate={{
          kind: "navigate",
          to: (rollup) => `/runs?grain=run&workflow=${rollup.workflowId}`,
          ariaLabel: (rollup) => `Show runs of ${rollup.workflowName}`,
        }}
        empty={{
          icon: <ListX className="size-5 text-[var(--text-muted)]" aria-hidden />,
          title: "No workflow ran in this window.",
          body: "Widen the date range or clear a filter to see more.",
          cta: (
            <Button variant="outline" size="sm">
              Clear
            </Button>
          ),
        }}
      />
    </div>
  );
}

const meta = {
  title: "Features/Runs/WorkflowGrain",
  component: WorkflowTable,
  parameters: { layout: "fullscreen", router: { initialEntries: ["/runs"] } },
  args: { rows: ROWS },
} satisfies Meta<typeof WorkflowTable>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const SameNamedWorkflows: Story = {
  args: {
    rows: [
      rollup({
        workflowId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa1234",
        workflowName: "Store Knowledge Sync",
        total: 20,
        succeeded: 18,
        failed: 2,
      }),
      rollup({
        workflowId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb5678",
        workflowName: "Store Knowledge Sync",
        total: 4,
        succeeded: 4,
        lastRunAt: NOW - 2 * 3_600_000,
      }),
      rollup({
        workflowId: "cccccccc-cccc-4ccc-8ccc-cccccccc9012",
        workflowName: "Invoice triage",
        total: 9,
        succeeded: 9,
        lastRunAt: NOW - 5 * 3_600_000,
      }),
    ],
  },
};

export const AllTroubleAndNoVerdict: Story = {
  args: {
    rows: [
      rollup({
        workflowId: "dddddddd-dddd-4ddd-8ddd-dddddddd3456",
        workflowName: "Nightly reconcile",
        total: 5,
        failed: 5,
        lastRunStatus: "failed",
      }),
      rollup({
        workflowId: "eeeeeeee-eeee-4eee-8eee-eeeeeeee7890",
        workflowName: "Invoice triage",
        total: 3,
        running: 3,
        lastRunStatus: "running",
        medianDurationMs: null,
      }),
    ],
  },
};

export const SummaryUnavailable: Story = {
  args: {
    rows: [
      ROWS[0],
      rollup({
        workflowId: "ffffffff-ffff-4fff-8fff-ffffffff0001",
        workflowName: "Quarterly export",
        lastRunAt: null,
        lastRunStatus: null,
        medianDurationMs: null,
        unavailable: true,
      }),
    ],
  },
};

export const NoWorkflowsRan: Story = { args: { rows: [] } };
