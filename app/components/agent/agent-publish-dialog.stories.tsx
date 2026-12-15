import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { MemoryRouter } from "react-router";

import { REPUBLISH, SAME_NAME } from "~/components/library/publish-identity-story-fixtures";

import { Button } from "~/components/ui/atoms/button";
import { AgentPublishDialog, type AgentPublishDialogProps } from "./agent-publish-dialog";

const READY = [
  { id: "name", label: "Name", met: true },
  { id: "prompt", label: "System prompt", met: true },
  { id: "model", label: "Model", met: true },
];

const meta = {
  title: "Features/Agent/AgentPublishDialog",
  component: AgentPublishDialog,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    open: true,
    agentName: "Contract Analyst",
    readiness: READY,
    onPublish: () => {},
    onCancel: () => {},
  },
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof AgentPublishDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

/** Requirements left: the checklist shows and Publish stays disabled. */
export const NotReady: Story = {
  args: {
    readiness: [
      { id: "name", label: "Name", met: true },
      { id: "prompt", label: "System prompt", met: false },
      { id: "anchors", label: "Alignment anchors", met: false },
    ],
  },
};

/** This draft was published before: what changed, and new version or separate variant. */
export const Republish: Story = {
  args: { identity: REPUBLISH },
};

/** An unrelated agent already has the name: a calm notice, with the name editable in place. */
export const SameName: Story = {
  args: { identity: SAME_NAME },
};

/** The publish request is in flight: nothing can dismiss the dialog. */
export const Publishing: Story = {
  args: { publishing: true },
};

function FromTriggerDemo(args: AgentPublishDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Publish
      </Button>
      <AgentPublishDialog {...args} open={open} onPublish={() => setOpen(false)} onCancel={() => setOpen(false)} />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const FromTrigger: Story = {
  args: { open: false },
  render: (args) => <FromTriggerDemo {...args} />,
};
