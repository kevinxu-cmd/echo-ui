import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import { VersionTitleDialog, type VersionTitleDialogProps } from "./version-title-dialog";

const meta = {
  title: "Features/Agent/VersionTitleDialog",
  component: VersionTitleDialog,
  args: {
    open: true,
    mode: "save",
    placeholder: "v4",
    onSave: () => {},
    onCancel: () => {},
  },
} satisfies Meta<typeof VersionTitleDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Saving a snapshot: the title is optional and falls back to the placeholder. */
export const Save: Story = {};

/** Renaming needs a title, so Save waits for one. */
export const Rename: Story = {
  args: { mode: "rename", initialValue: "Tighter refusal policy" },
};

export const Saving: Story = {
  args: { saving: true, initialValue: "Tighter refusal policy" },
};

function FromTriggerDemo(args: VersionTitleDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Rename version
      </Button>
      <VersionTitleDialog {...args} open={open} onSave={() => setOpen(false)} onCancel={() => setOpen(false)} />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const FromTrigger: Story = {
  args: { open: false, mode: "rename", initialValue: "Tighter refusal policy" },
  render: (args) => <FromTriggerDemo {...args} />,
};
