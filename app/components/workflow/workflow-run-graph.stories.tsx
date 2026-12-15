import type { Meta, StoryObj } from "@storybook/react-vite";

import { STORY_PREVIEWS } from "~/components/home/home-story-fixtures";
import { WorkflowRunGraph } from "./workflow-run-graph";

const WAITING = STORY_PREVIEWS["r-41"]!.graph!;
const FAILED = STORY_PREVIEWS["r-17"]!.graph!;

const meta = {
  title: "Features/Workflow/WorkflowRunGraph",
  component: WorkflowRunGraph,
  args: { graph: WAITING, size: "panel", focusLabel: "Waiting on you" },
  decorators: [
    (Story) => (
      <div className="w-[380px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowRunGraph>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A run's steps as dots on a line, the one in focus labeled. */
export const Panel: Story = {};

/** A failed run. */
export const Failed: Story = { args: { graph: FAILED, focusLabel: "Failed here" } };

/** The small version in a list row. */
export const Row: Story = { args: { size: "row", focusLabel: null } };
