import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowCanvas, WorkflowGraphView } from "./canvas";
import { useWorkflowCanvasReducer } from "./canvas-state";
import { useWorkflowGraphActions } from "./use-workflow-graph-actions";
import { STORY_AGENT_OPTIONS as AGENTS, STORY_GRAPH as GRAPH } from "./workflow-story-fixtures";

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
