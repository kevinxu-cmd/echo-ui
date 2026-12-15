import type { Meta, StoryObj } from "@storybook/react-vite";

import { noop, STORY_AGENT, STORY_EDGES, STORY_LIBRARY, STORY_TRIGGER } from "./inspector-story-fixtures";
import { WorkflowTriggerInspectorPanel } from "./trigger-inspector";

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[380px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

/**
 * The right-hand editor drawer's trigger inspector at the drawer's width. The
 * trigger holds a webhook, a schedule, and an event, so every field kind it can
 * show is on screen.
 */
const meta = {
  title: "Features/Workflow/Inspectors/TriggerInspector",
  component: WorkflowTriggerInspectorPanel,
  decorators: [
    (Story) => (
      <Drawer>
        <Story />
      </Drawer>
    ),
  ],
  args: {
    triggers: [STORY_TRIGGER],
    selectedTriggerId: STORY_TRIGGER.id,
    selectedDefinitionId: "d-webhook",
    onSelectTrigger: noop,
    onAddDefinition: noop,
    onRemoveTriggerEntry: noop,
    onPatchNode: noop,
    onPatchDefinition: noop,
    edges: STORY_EDGES,
    agents: [STORY_AGENT],
    agentPickerOptions: STORY_LIBRARY,
    onFocusConnectedNode: noop,
  },
} satisfies Meta<typeof WorkflowTriggerInspectorPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};
