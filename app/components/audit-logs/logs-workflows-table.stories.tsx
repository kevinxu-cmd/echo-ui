import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunSummary } from "~/lib/workflows.mappers";
import { LogsWorkflowsTable } from "./logs-workflows-table";
import { ORG_RUNS } from "./overview/overview-story-fixtures";

const RUNS = ORG_RUNS.slice(0, 8);

function Table() {
  const [selectedRun, setSelectedRun] = useState<string | null>(RUNS[0]?.id ?? null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  return (
    <LogsWorkflowsTable
      runs={RUNS}
      query={{ sort: "created_at", order: "desc" }}
      sortPathname="/audit-logs/workflows"
      selectedRunId={selectedRun}
      onSelectRun={(run: RunSummary) => setSelectedRun(run.id)}
      selectedRunIds={selected}
      onSelectedRunIdsChange={setSelected}
      hasMore
      loadingMore={false}
      onLoadMore={() => {}}
      shownCount={RUNS.length}
      matchedTotal={ORG_RUNS.length}
      filtersActive={false}
      onClearFilters={() => {}}
    />
  );
}

const meta = {
  title: "Features/Logs/LogsWorkflowsTable",
  parameters: { router: { initialEntries: ["/audit-logs/workflows"] } },
  decorators: [
    (Story) => (
      <div className="flex h-[480px] w-full flex-col">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** A workflow's runs, newest first, with more to load. */
export const Default: Story = { render: () => <Table /> };
