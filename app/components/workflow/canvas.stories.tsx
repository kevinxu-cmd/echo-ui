import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowCanvas, WorkflowGraphView } from "./canvas";
import { CANVAS_WORLD_PX, type AgentPickerOption, type CanvasGraph } from "./canvas-model";
import { useWorkflowCanvasReducer } from "./canvas-state";
import { useWorkflowGraphActions } from "./use-workflow-graph-actions";

/** Real graphs sit around the middle of the world (see canvas-serialize); near its edge the world clamp skews layout. */
const X = CANVAS_WORLD_PX / 2;
const Y = CANVAS_WORLD_PX / 2;

/** trigger -> triage -> (billing | checkpoint): one of every node kind the editor draws. */
const GRAPH: CanvasGraph = {
  triggers: [
    {
      id: "t1",
      x: X,
      y: Y,
      configured: true,
      definitions: [{ id: "d1", triggerAddKind: "schedule", scheduleTimeLocal: "09:00", scheduleRepeat: "weekly", scheduleWeekdays: [1, 3, 5] }],
    },
  ],
  agents: [
    { id: "triage", x: X + 300, y: Y, assigned: true, libraryName: "Support Triage" },
    { id: "billing", x: X + 600, y: Y - 120, assigned: true, libraryName: "Billing Assistant" },
  ],
  humans: [{ id: "h1", x: X + 600, y: Y + 140 }],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "triage" },
    { id: "e2", fromKind: "agent", fromId: "triage", toKind: "agent", toId: "billing" },
    { id: "e3", fromKind: "agent", fromId: "triage", toKind: "human", toId: "h1" },
  ],
};

const AGENTS: AgentPickerOption[] = [
  { id: "agent-1", label: "Support Triage", description: "Sorts refund requests by policy", icon: "Bot" },
  { id: "agent-2", label: "Billing Assistant", description: "Answers invoice questions", icon: "FileSearch" },
];

function EditorHarness() {
  const store = useWorkflowCanvasReducer(GRAPH);
  const graphActions = useWorkflowGraphActions(store);
  return <WorkflowCanvas store={store} graphActions={graphActions} agentOptions={AGENTS} autoCenterOnMount />;
}

const frame = (Story: () => React.ReactNode) => (
  <div className="relative flex h-[640px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)]">
    <Story />
  </div>
);

const meta = {
  title: "Features/Workflow/Canvas",
  component: WorkflowGraphView,
  decorators: [frame],
  args: {
    className: "absolute inset-0",
    triggers: GRAPH.triggers,
    agents: GRAPH.agents,
    humans: GRAPH.humans ?? [],
    edges: GRAPH.edges,
  },
} satisfies Meta<typeof WorkflowGraphView>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The draft editor: palette drawer, toolbar and editable nodes. */
export const Editor: Story = {
  render: () => <EditorHarness />,
};

/** The read-only graph with its run dock (Run mode). Hover a dock button for its hint. */
export const RunDock: Story = {
  args: {
    onRun: () => {},
    runDisabled: false,
    running: false,
    onStop: () => {},
    stopDisabled: true,
    stopping: false,
  },
};
