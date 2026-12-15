import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowSidebar } from "./workflow-sidebar";
import { STORY_VERSIONS } from "./workflow-story-fixtures";

function Sidebar() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <WorkflowSidebar
      versions={STORY_VERSIONS}
      headVersionId="ver-4"
      selectedVersionId={selected}
      onSelectVersion={setSelected}
      onRestoreVersion={() => {}}
      onRenameVersion={() => {}}
      onDeleteVersion={() => {}}
    />
  );
}

const meta = {
  title: "Features/Workflow/WorkflowSidebar",
  component: WorkflowSidebar,
  args: { onSelectVersion: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[260px] rounded-[12px] bg-[var(--bg-secondary)] p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowSidebar>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A draft's saved versions in the app sidebar; click one to view it. */
export const Default: Story = { render: () => <Sidebar /> };
