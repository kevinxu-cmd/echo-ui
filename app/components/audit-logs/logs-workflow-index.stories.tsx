import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { LogsWorkflowIndex } from "./logs-workflow-index";
import { ROLLUPS } from "./overview/overview-story-fixtures";

function Index({ empty = false }: { empty?: boolean }) {
  const [preview, setPreview] = useState<string | null>(ROLLUPS[0]?.workflowId ?? null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  return (
    <LogsWorkflowIndex
      rollups={empty ? [] : ROLLUPS}
      onOpenWorkflow={() => {}}
      workflowRunsHref={(r) => `/audit-logs/workflows?workflow=${r.workflowId}`}
      onPreviewWorkflow={(r) => setPreview(r.workflowId)}
      previewWorkflowId={preview}
      selectedWorkflowIds={selected}
      onSelectedWorkflowIdsChange={setSelected}
      filtersActive={empty}
      onClearFilters={() => {}}
    />
  );
}

const meta = {
  title: "Features/Logs/LogsWorkflowIndex",
  decorators: [
    (Story) => (
      <div className="flex h-[420px] w-full flex-col">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Each workflow's run counts and last run; click a row to preview its latest run. */
export const Default: Story = { render: () => <Index /> };

/** No workflow matches the filters. */
export const NoMatches: Story = { render: () => <Index empty /> };
