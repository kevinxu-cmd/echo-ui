import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Button } from "~/components/ui/atoms/button";

import { WorkflowForkDialog, type WorkflowForkDialogProps } from "./workflow-fork-dialog";

/** Owns `open` so every action really closes, and the trigger reopens. */
function Demo(props: WorkflowForkDialogProps) {
  const [open, setOpen] = useState(props.open);
  const close = (callback?: () => void) => () => {
    setOpen(false);
    callback?.();
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Fork
      </Button>
      <WorkflowForkDialog
        {...props}
        open={open}
        onStartNew={close(props.onStartNew)}
        onViewOriginal={props.onViewOriginal ? close(props.onViewOriginal) : undefined}
        onCancel={close(props.onCancel)}
      />
    </>
  );
}

const meta = {
  title: "Features/Workflow/WorkflowForkDialog",
  component: WorkflowForkDialog,
  render: (args) => <Demo {...args} />,
  args: {
    open: true,
    workflowName: "Invoice Intake",
    onStartNew: fn(),
    onViewOriginal: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof WorkflowForkDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The owner of the source draft can review it before forking. */
export const WithReview: Story = {};

/** Somebody else's workflow: starting a new draft is the only way in. */
export const StartOnly: Story = {
  args: { showViewOriginal: false },
};
