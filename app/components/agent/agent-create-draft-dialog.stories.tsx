import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import { AgentCreateDraftDialog, type AgentCreateDraftDialogProps } from "./agent-create-draft-dialog";

const meta = {
  title: "Features/Agent/AgentCreateDraftDialog",
  component: AgentCreateDraftDialog,
  args: {
    open: true,
    agentName: "Contract Analyst",
    onCreate: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof AgentCreateDraftDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The agent came from a draft the viewer can open, so "View draft" joins the footer. */
export const WithViewDraft: Story = {
  args: { onViewDraft: () => {} },
};

function FromTriggerDemo(args: AgentCreateDraftDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Edit agent
      </Button>
      <AgentCreateDraftDialog
        {...args}
        open={open}
        onCreate={() => setOpen(false)}
        onViewDraft={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const FromTrigger: Story = {
  args: { open: false },
  render: (args) => <FromTriggerDemo {...args} />,
};
