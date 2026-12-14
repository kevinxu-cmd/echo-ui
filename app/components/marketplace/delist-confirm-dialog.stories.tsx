import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { fn } from "storybook/test";

import { Button } from "~/components/ui/atoms/button";

import { DelistConfirmDialog } from "./delist-confirm-dialog";

/** Mounted while there is a target, as every caller does; the trigger brings it back. */
function Demo(props: ComponentProps<typeof DelistConfirmDialog>) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Remove from Marketplace
      </Button>
      {open ? (
        <DelistConfirmDialog
          {...props}
          onConfirm={() => {
            setOpen(false);
            props.onConfirm();
          }}
          onCancel={() => {
            setOpen(false);
            props.onCancel();
          }}
        />
      ) : null}
    </>
  );
}

const meta = {
  title: "Features/Marketplace/DelistConfirmDialog",
  component: DelistConfirmDialog,
  render: (args) => <Demo {...args} />,
  args: {
    name: "Contract Reviewer",
    noun: "agent",
    onConfirm: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof DelistConfirmDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Agent: Story = {};

export const Workflow: Story = {
  args: { name: "Invoice Intake", noun: "workflow" },
};
