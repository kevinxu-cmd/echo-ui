import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ComponentProps } from "react";

import { Button } from "~/components/ui/atoms/button";
import { SetUpTriggerDialog } from "./set-up-trigger-dialog";

const meta = {
  title: "Features/Workflow/SetUpTriggerDialog",
  component: SetUpTriggerDialog,
  args: {
    webhookUrl: "https://api.example.com/workflows/webhooks/execute",
    webhookTokenRedacted: "whk_••••••••3f9a",
    hasWebhookToken: true,
    canWrite: true,
    onCopyUrl: () => {},
    onRotate: () => {},
    onClose: () => {},
  },
} satisfies Meta<typeof SetUpTriggerDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const WithSecret: Story = {};

/** No secret minted yet: the endpoint exists, the caller has nothing to send. */
export const NoSecret: Story = {
  args: { hasWebhookToken: false, webhookTokenRedacted: null },
};

/** A viewer who cannot edit sees why Regenerate is off. */
export const ReadOnly: Story = {
  args: { canWrite: false },
};

function FromTriggerDemo(args: ComponentProps<typeof SetUpTriggerDialog>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Set up trigger
      </Button>
      {open ? <SetUpTriggerDialog {...args} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** Opened from a button, so closing it hands focus back. */
export const FromTrigger: Story = {
  render: (args) => <FromTriggerDemo {...args} />,
};
