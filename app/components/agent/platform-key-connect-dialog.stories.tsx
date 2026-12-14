import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import type { ToolConnectionEntry } from "~/lib/agents.server";
import { PlatformKeyConnectDialog, type PlatformKeyConnectDialogProps } from "./platform-key-connect-dialog";

const JIRA: ToolConnectionEntry = {
  provider: "jira",
  name: "Jira",
  connected: false,
  configured: true,
  auth_mode: "platform_key",
  category: "integration",
  credential_fields: [
    { key: "email", label: "email", secret: false },
    { key: "api_token", label: "api_token", secret: true },
    { key: "site", label: "site", secret: false },
  ],
  scope_options: [],
  tools: [],
  auth_actions: [],
  actions: [],
};

const meta = {
  title: "Features/Agent/PlatformKeyConnectDialog",
  component: PlatformKeyConnectDialog,
  args: {
    open: true,
    entry: JIRA,
    saving: false,
    onConnect: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof PlatformKeyConnectDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** The provider rejected the credentials; the dialog stays open to fix them. */
export const WithError: Story = {
  args: { error: "Jira rejected the API token. Check that it belongs to this email address." },
};

/** Connecting: the fields lock and nothing can dismiss the dialog. */
export const Saving: Story = {
  args: { saving: true },
};

function FromTriggerDemo(args: PlatformKeyConnectDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Connect Jira
      </Button>
      <PlatformKeyConnectDialog {...args} open={open} onConnect={() => setOpen(false)} onCancel={() => setOpen(false)} />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const FromTrigger: Story = {
  args: { open: false },
  render: (args) => <FromTriggerDemo {...args} />,
};
