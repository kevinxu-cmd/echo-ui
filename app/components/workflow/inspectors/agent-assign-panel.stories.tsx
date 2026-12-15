import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowAgentAssignPanel } from "./agent-assign-panel";
import { noop, STORY_LIBRARY } from "./inspector-story-fixtures";

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[380px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

const meta = {
  title: "Features/Workflow/Inspectors/AgentAssignPanel",
  component: WorkflowAgentAssignPanel,
  args: { libraryOptions: STORY_LIBRARY, integrationOptions: [], onAssignFromLibrary: noop },
  decorators: [
    (Story) => (
      <Drawer>
        <div className="h-[360px]">
          <Story />
        </div>
      </Drawer>
    ),
  ],
} satisfies Meta<typeof WorkflowAgentAssignPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** An agent node with no agent yet. Pick from Library opens the list of agents. */
export const Default: Story = {};
