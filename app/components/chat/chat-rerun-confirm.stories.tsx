import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "~/components/ui/atoms/button";
import { ChatRerunConfirm } from "./chat-rerun-confirm";

const meta = {
  title: "Features/Chat/ChatRerunConfirm",
  component: ChatRerunConfirm,
  args: {
    open: true,
    onOpenChange: () => {},
    agentName: "Finance",
    sourceTitle: "MSA liability review",
    turnCount: 6,
    onConfirm: () => {},
  },
} satisfies Meta<typeof ChatRerunConfirm>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Click the button to see the confirmation: the agent, the thread it replays,
 * and the number of prompts, which is also the number of model calls. Rerun and
 * Cancel both close it here.
 */
export const Default: Story = {
  parameters: { docs: { story: { height: 256 } } },
  render: function RerunConversation() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Rerun conversation in Finance
        </Button>
        <ChatRerunConfirm
          open={open}
          onOpenChange={setOpen}
          agentName="Finance"
          sourceTitle="MSA liability review"
          turnCount={6}
          onConfirm={() => setOpen(false)}
        />
      </>
    );
  },
};

// Open on mount, for the Storybook canvas. The docs leave these out: a dialog
// that opens on mount pulls the reader's focus into its preview and scrolls the
// page. Default above is the same dialog, opened from a button.
export const SixTurns: Story = {
  tags: ["!docs"],
};

// A long thread, where the call count is the thing worth reading twice.
export const LongThread: Story = {
  tags: ["!docs"],
  args: { turnCount: 24 },
};
