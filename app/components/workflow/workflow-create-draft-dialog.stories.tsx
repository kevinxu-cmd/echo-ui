import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Button } from "~/components/ui/atoms/button";

import { WorkflowCreateDraftDialog, type WorkflowCreateDraftDialogProps } from "./workflow-create-draft-dialog";

/** Owns `open` so every action really closes, and the trigger reopens. */
function Demo(props: WorkflowCreateDraftDialogProps) {
  const [open, setOpen] = useState(props.open);
  const close = (callback?: () => void) => () => {
    setOpen(false);
    callback?.();
  };
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Edit
      </Button>
      <WorkflowCreateDraftDialog
        {...props}
        open={open}
        onCreate={close(props.onCreate)}
        onViewDraft={props.onViewDraft ? close(props.onViewDraft) : undefined}
        onCancel={close(props.onCancel)}
      />
    </>
  );
}

const meta = {
  title: "Features/Workflow/WorkflowCreateDraftDialog",
  component: WorkflowCreateDraftDialog,
  render: (args) => <Demo {...args} />,
  args: {
    open: true,
    workflowName: "Invoice Intake",
    onCreate: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof WorkflowCreateDraftDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The owner also gets a way back to the draft this was published from. */
export const WithSourceDraft: Story = {
  args: { onViewDraft: fn() },
};
