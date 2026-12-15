import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowVersionRail } from "./workflow-version-rail";
import { STORY_VERSIONS } from "./workflow-story-fixtures";

function Rail({ disabled = false }: { disabled?: boolean }) {
  const [selected, setSelected] = useState<string | null>("ver-3");
  return (
    <WorkflowVersionRail
      versions={STORY_VERSIONS}
      headVersionId="ver-4"
      selectedVersionId={selected}
      onSelectVersion={setSelected}
      onRestore={() => {}}
      canRestore
      onRename={() => {}}
      canRename
      onDelete={() => {}}
      canDelete
      selectDisabledReason={disabled ? "Save your changes before browsing versions." : null}
    />
  );
}

const meta = {
  title: "Features/Workflow/WorkflowVersionRail",
  component: WorkflowVersionRail,
  args: { versions: STORY_VERSIONS, headVersionId: "ver-4", selectedVersionId: null, onSelectVersion: () => {} },
  decorators: [
    (Story) => (
      <div className="w-[260px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowVersionRail>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Versions newest first; an older one is open, with restore, rename, and delete in its menu. */
export const Default: Story = { render: () => <Rail /> };

/** Browsing is off while there are unsaved changes. */
export const SelectDisabled: Story = { render: () => <Rail disabled /> };
