import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { WorkflowEditorMode } from "./editor-mode";
import { EditorModeSwitch } from "./editor-mode-switch";

const meta = {
  title: "Features/Workflow/EditorModeSwitch",
  component: EditorModeSwitch,
  args: { mode: "canvas", onModeChange: () => {}, hasDraft: true },
  argTypes: {
    mode: { control: "inline-radio", options: ["canvas", "run"] },
    onModeChange: { control: false },
  },
} satisfies Meta<typeof EditorModeSwitch>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The switch at the top of the workflow editor. Canvas is where you build the
 * workflow, and Run is where you start runs and follow them. Click a mode to
 * switch to it.
 */
export const Default: Story = {
  render: function ModeSwitch() {
    const [mode, setMode] = useState<WorkflowEditorMode>("canvas");
    return <EditorModeSwitch mode={mode} onModeChange={setMode} hasDraft />;
  },
};

/**
 * Until the workflow's draft is saved there is nothing to run, so Run is
 * disabled, with a tooltip that says to save the draft first.
 */
export const NoDraftYet: Story = {
  name: "Before the draft is saved",
  args: { hasDraft: false },
};

// Run selected, for the Storybook canvas. The docs reach it from Default by
// clicking Run.
export const RunMode: Story = {
  tags: ["!docs"],
  args: { mode: "run" },
};
