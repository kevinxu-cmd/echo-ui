import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Eye, Trash2, UploadCloud } from "lucide-react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import { Button } from "../atoms/button";
import { Checkbox } from "../atoms/checkbox";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "../molecules/menu";
import { ConfirmDialog, type ConfirmDialogProps } from "./confirm-dialog";

/** Owns `open` so Cancel, Escape and a resolved confirm really close, and the trigger reopens. */
function Demo(props: ConfirmDialogProps) {
  const [open, setOpen] = useState(props.open);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Open confirm
      </Button>
      <ConfirmDialog
        {...props}
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          props.onOpenChange(next);
        }}
      />
    </>
  );
}

const meta = {
  title: "Organisms/ConfirmDialog",
  component: ConfirmDialog,
  render: (args) => <Demo {...args} />,
  args: {
    open: true,
    onOpenChange: fn(),
    onConfirm: fn(),
    title: "Publish Renewal Risk Analyst?",
    description: "Everyone in the workspace can chat with the published version.",
    confirmLabel: "Publish",
  },
} satisfies Meta<typeof ConfirmDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { icon: UploadCloud } };

export const Destructive: Story = {
  args: {
    tone: "destructive",
    icon: Trash2,
    title: "Delete Renewals?",
    description: "Members stay in the organization but are unassigned from this team. This can't be undone.",
    confirmLabel: "Delete team",
  },
};

export const Warning: Story = {
  args: {
    tone: "warning",
    icon: Eye,
    title: "Change visibility?",
    description: "Changing visibility applies to every version in this draft, not just the current one.",
    confirmLabel: "Change visibility",
  },
};

/** No icon, the compact shape the workflow confirms use. */
export const Plain: Story = {
  args: {
    title: "Restore v3?",
    description: "Your canvas is replaced by v3. Later versions stay in the history.",
    confirmLabel: "Restore",
  },
};

/** A save the caller tracks itself: every button and close path is held. */
export const Busy: Story = {
  args: { ...Destructive.args, busy: true },
};

/** A confirm that fails keeps the dialog open, says so, and hands focus back to retry. */
export const Failed: Story = {
  args: {
    ...Destructive.args,
    onConfirm: fn(() => Promise.reject(new Error("409"))),
  },
  play: async () => {
    const body = within(document.body);
    await userEvent.click(await body.findByRole("button", { name: "Delete team" }));
    await expect(await body.findByRole("alert")).toBeInTheDocument();
  },
};

export const WithBody: Story = {
  args: {
    title: "Leave without saving?",
    description: "You have unsaved changes that will be lost if you leave this page.",
    confirmLabel: "Leave",
    cancelLabel: "Stay",
    children: <DontShowAgain />,
  },
};

/** Extra body content: the house Checkbox, named by its label. */
function DontShowAgain() {
  const [checked, setChecked] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <Checkbox id="confirm-dont-show" checked={checked} onChange={() => setChecked(!checked)} />
      <label htmlFor="confirm-dont-show" className="text-small text-[var(--text-secondary)]">
        Don&apos;t show again
      </label>
    </div>
  );
}

/** Opened from a menu row, the common path. With the mouse, focus starts on Cancel without a ring; with the keyboard, the ring shows. */
export const FromMenu: Story = {
  args: { ...Destructive.args, open: false },
  render: function FromMenu(args) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Menu>
          <MenuTrigger asChild>
            <Button variant="outline">Team actions</Button>
          </MenuTrigger>
          <MenuContent align="start">
            <MenuItem icon={<Trash2 />} destructive onSelect={() => setOpen(true)}>
              Delete team
            </MenuItem>
          </MenuContent>
        </Menu>
        <ConfirmDialog {...args} open={open} onOpenChange={setOpen} />
      </>
    );
  },
  play: async () => {
    const body = within(document.body);
    await userEvent.click(body.getByRole("button", { name: "Team actions" }));
    await userEvent.click(await body.findByRole("menuitem", { name: "Delete team" }));
    const cancel = await body.findByRole("button", { name: "Cancel" });
    await waitFor(() => expect(cancel).toHaveFocus());
    await expect(cancel.matches(":focus-visible")).toBe(false);
  },
};
