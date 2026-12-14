import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import { AgentForkDialog, type AgentForkDialogProps } from "./agent-fork-dialog";

const meta = {
  title: "Features/Agent/AgentForkDialog",
  component: AgentForkDialog,
  args: {
    open: true,
    agentName: "Contract Analyst",
    onStartNew: () => {},
    onViewOriginal: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof AgentForkDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const WithViewOriginal: Story = {};

/** Only the fork path: the viewer cannot open the source draft. */
export const StartNewOnly: Story = {
  args: { showViewOriginal: false },
};

function FromTriggerDemo(args: AgentForkDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Use agent
      </Button>
      <AgentForkDialog
        {...args}
        open={open}
        onStartNew={() => setOpen(false)}
        onViewOriginal={() => setOpen(false)}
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
