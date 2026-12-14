import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Button } from "~/components/ui/atoms/button";

import { MarketplaceListingDialog, type MarketplaceListingDialogProps } from "./marketplace-listing-dialog";

/** Owns `open` so Cancel and Escape really close, and the trigger reopens. */
function Demo(props: MarketplaceListingDialogProps) {
  const [open, setOpen] = useState(props.open);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        List on Marketplace
      </Button>
      <MarketplaceListingDialog
        {...props}
        open={open}
        onCancel={() => {
          setOpen(false);
          props.onCancel();
        }}
      />
    </>
  );
}

const meta = {
  title: "Features/Marketplace/MarketplaceListingDialog",
  component: MarketplaceListingDialog,
  render: (args) => <Demo {...args} />,
  args: {
    open: true,
    target: {
      id: "agent-1",
      kind: "agent",
      name: "Contract Reviewer",
      sources: [{ source: "Prompt", text: "Review the contract and list every deviation from our standard terms." }],
    },
    onSubmit: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof MarketplaceListingDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Nothing in the build looks workspace-specific, so the confirm is live at once. */
export const Clean: Story = {};

/** Each finding needs a tick before the confirm unlocks. */
export const NeedsReview: Story = {
  args: {
    target: {
      id: "wf-1",
      kind: "workflow",
      name: "Invoice Intake",
      sources: [
        { source: "Prompt", text: "Escalate disputes to dana@acme-internal.com and log them in https://wiki.acme.io/ap." },
        { source: "Step 2: Notify", text: "Call +1 415 555 0134 if the amount is over $10k." },
      ],
    },
  },
};

/** A credential blocks listing outright; there is nothing to tick. */
export const Blocked: Story = {
  args: {
    target: {
      id: "agent-2",
      kind: "agent",
      name: "Slack Poster",
      sources: [{ source: "Prompt", text: "Use xoxb-1234567890-abcdefghijkl to post the summary." }],
    },
  },
};

/** The request is in flight: nothing can dismiss the dialog. */
export const Listing: Story = {
  args: { listing: true },
};

/** The server refused after the review said yes; its way out sits under the sentence. */
export const ServerRefusal: Story = {
  args: {
    error: {
      message: "This agent has no description to list it under.",
      action: (
        <a href="#draft" className="text-small font-medium text-[var(--text-primary)] underline-offset-2 hover:underline">
          Open the draft to add one
        </a>
      ),
    },
  },
};
