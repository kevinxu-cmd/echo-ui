import type { Meta, StoryObj } from "@storybook/react-vite";

import type { WorkflowGraphShape } from "./workflow-graph-thumbnail-layout";
import { WorkflowGraphThumbnail } from "./workflow-graph-thumbnail";

const DEEP: WorkflowGraphShape = {
  nodes: Array.from({ length: 9 }, (_, i) => ({ type: i === 0 ? "trigger" : "agent" })),
  edges: Array.from({ length: 8 }, (_, i) => [i, i + 1]),
};

const WIDE: WorkflowGraphShape = {
  nodes: [{ type: "trigger" }, ...Array.from({ length: 7 }, () => ({ type: "agent" }))],
  edges: Array.from({ length: 7 }, (_, i) => [0, i + 1]),
};

const meta = {
  title: "Features/Workflow/WorkflowGraphThumbnail",
  component: WorkflowGraphThumbnail,
  // Every story draws its own shape; with none, the thumbnail renders nothing.
  args: { shape: null },
  argTypes: { shape: { control: false } },
  decorators: [
    // The band of a workflow card that holds the drawing.
    (Story) => (
      <div className="w-[300px] rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowGraphThumbnail>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A trigger that fans out to three steps running in parallel, which rejoin at
 * an approval. Steps that run at the same time stack in one column.
 */
export const FanOutAndRejoin: Story = {
  name: "Fan out and rejoin",
  render: () => (
    <WorkflowGraphThumbnail
      shape={{
        nodes: [{ type: "trigger" }, { type: "agent" }, { type: "agent" }, { type: "agent" }, { type: "human" }],
        edges: [
          [0, 1],
          [0, 2],
          [0, 3],
          [1, 4],
          [2, 4],
          [3, 4],
        ],
      }}
    />
  ),
};

/** Steps that run one after another draw as a straight line. The round mark is the trigger, where every run starts. */
export const Linear: Story = {
  name: "Straight line",
  render: () => (
    <WorkflowGraphThumbnail
      shape={{
        nodes: [{ type: "trigger" }, { type: "agent" }, { type: "agent" }, { type: "human" }],
        edges: [
          [0, 1],
          [1, 2],
          [2, 3],
        ],
      }}
    />
  ),
};

/** A long chain of steps shrinks to fit the card's width. */
export const Deep: Story = {
  name: "Many steps in a row",
  args: { shape: DEEP },
};

/** Seven steps running in parallel off the trigger close up to fit the band's height. */
export const Wide: Story = {
  name: "Many steps in parallel",
  args: { shape: WIDE },
};

/** A workflow with only its trigger draws a single mark. */
export const TriggerOnly: Story = {
  name: "Trigger only",
  args: { shape: { nodes: [{ type: "trigger" }], edges: [] } },
};

// With no shape the thumbnail renders nothing, which leaves an empty frame
// here. The docs leave it out; the component's summary covers the case.
export const NoShape: Story = {
  tags: ["!docs"],
};
