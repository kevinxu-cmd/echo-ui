import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import type { ToolConnectionEntry } from "~/lib/agents.server";
import { GoogleOAuthConnectDialog, type GoogleOAuthConnectDialogProps } from "./google-oauth-connect-dialog";

const GMAIL: ToolConnectionEntry = {
  provider: "gmail",
  name: "Gmail",
  connected: false,
  configured: true,
  auth_mode: "oauth",
  category: "integration",
  credential_fields: [],
  scope_options: [
    {
      crudl: "read",
      label: "Read email",
      description: "Search and read messages and threads in the connected mailbox.",
      scopes: ["https://www.googleapis.com/auth/gmail.readonly"],
      default: true,
    },
    {
      crudl: "create",
      label: "Send email",
      description: "Draft and send messages on behalf of the connected account.",
      scopes: ["https://www.googleapis.com/auth/gmail.send"],
      default: false,
    },
    {
      crudl: "update",
      label: "Organize email",
      description: "Apply labels, archive and mark messages as read.",
      scopes: ["https://www.googleapis.com/auth/gmail.modify"],
      default: false,
    },
  ],
  tools: [],
  auth_actions: [],
  actions: [],
};

const meta = {
  title: "Features/Agent/GoogleOAuthConnectDialog",
  component: GoogleOAuthConnectDialog,
  args: {
    open: true,
    entry: GMAIL,
    saving: false,
    onConnect: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof GoogleOAuthConnectDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Redirecting to Google: the choices lock and nothing can dismiss the dialog. */
export const Saving: Story = {
  args: { saving: true },
};

function FromTriggerDemo(args: GoogleOAuthConnectDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Connect Gmail
      </Button>
      <GoogleOAuthConnectDialog {...args} open={open} onConnect={() => setOpen(false)} onCancel={() => setOpen(false)} />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const FromTrigger: Story = {
  args: { open: false },
  render: (args) => <FromTriggerDemo {...args} />,
};
