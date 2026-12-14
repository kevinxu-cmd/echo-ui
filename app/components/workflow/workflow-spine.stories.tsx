import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { WorkflowSpine } from "./workflow-spine";
import type { SpineEntry, SpineLeaf } from "./workflow-spine-model";

function leaf(
  id: string,
  kind: SpineLeaf["kind"],
  label: string,
  { sublabel = null, depth = 0 }: { sublabel?: string | null; depth?: number } = {},
): SpineLeaf {
  return { type: "leaf", id, kind, label, sublabel, depth, iterations: null };
}

// Agents carry their number on the graph, such as Agent_1, as a sublabel.
const ENTRIES: SpineEntry[] = [
  leaf("n-trigger", "trigger", "Webhook"),
  {
    type: "group",
    id: "group:1",
    label: "Parallel",
    depth: 0,
    children: [
      leaf("n-extract", "agent", "Extract clauses", { sublabel: "Agent_1", depth: 1 }),
      leaf("n-classify", "agent", "Classify risk", { sublabel: "Agent_2", depth: 1 }),
    ],
  },
  leaf("n-review", "human", "Legal review"),
  leaf("n-upload", "file_upload", "Signed copy"),
];

const STATUSES: Record<string, WorkflowRunStatus> = {
  "n-trigger": "succeeded",
  "n-extract": "succeeded",
  "n-classify": "failed",
  "n-review": "waiting",
  "n-upload": "pending",
};

const LINEAR: SpineEntry[] = [
  leaf("n-trigger", "trigger", "Webhook"),
  leaf("n-extract", "agent", "Extract clauses", { sublabel: "Agent_1" }),
  leaf("n-review", "human", "Legal review"),
  leaf("n-upload", "file_upload", "Signed copy"),
];

const meta = {
  title: "Features/Workflow/WorkflowSpine",
  component: WorkflowSpine,
  args: { entries: ENTRIES, selectedNodeId: "n-extract", onSelectNode: () => {}, className: "w-[220px]" },
  argTypes: {
    entries: { control: false },
    statusByNode: { control: false },
    onSelectNode: { control: false },
  },
  decorators: [
    // The panel beside the graph that holds the spine.
    (Story) => (
      <div className="w-fit rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-1.5">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowSpine>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A workflow whose two agents run in parallel, so they sit together in a
 * Parallel folder. Click a step to select it, and click it again to clear the
 * selection. Click the folder to collapse it.
 */
export const Default: Story = {
  render: function SelectableSpine() {
    const [selected, setSelected] = useState<string | null>("n-extract");
    return (
      <WorkflowSpine
        entries={ENTRIES}
        selectedNodeId={selected}
        onSelectNode={(nodeId) => setSelected((current) => (current === nodeId ? null : nodeId))}
        className="w-[220px]"
      />
    );
  },
};

/**
 * With a run's status, each step shows a dot in its status color. A step that
 * has not started shows an outline, so it never looks finished.
 */
export const WithRunStatus: Story = {
  name: "With run status",
  args: { statusByNode: STATUSES },
};

/** A step that ran more than once in a run shows how many times, instead of a row for each. */
export const LoopCounts: Story = {
  name: "Steps that ran more than once",
  args: {
    statusByNode: STATUSES,
    entries: ENTRIES.map((entry) =>
      entry.type === "group"
        ? { ...entry, children: entry.children.map((leaf) => (leaf.id === "n-extract" ? { ...leaf, iterations: 8 } : leaf)) }
        : entry,
    ),
  },
};

/** A workflow whose steps run one after another has no folders. */
export const Linear: Story = {
  name: "No parallel steps",
  args: { entries: LINEAR },
};
