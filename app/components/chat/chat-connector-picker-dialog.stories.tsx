import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import type { BrowseEntry } from "~/components/workflow/run/connector-file-picker";
import { ChatConnectorPickerDialog } from "./chat-connector-picker-dialog";

const ENTRIES: BrowseEntry[] = [
  { fileId: "f1", name: "Q3 invoices", path: "/Q3 invoices", mimeType: "folder", sizeBytes: 0, isFolder: true },
  { fileId: "f2", name: "msa-acme-2026.pdf", path: "/msa-acme-2026.pdf", mimeType: "application/pdf", sizeBytes: 482_113, isFolder: false },
  { fileId: "f3", name: "rate-card.xlsx", path: "/rate-card.xlsx", mimeType: "application/vnd.ms-excel", sizeBytes: 38_912, isFolder: false },
];

const meta = {
  title: "Features/Chat/ChatConnectorPickerDialog",
  component: ChatConnectorPickerDialog,
  args: {
    open: true,
    connections: [
      { id: "c1", provider: "google_drive", displayName: "Finance shared drive" },
      { id: "c2", provider: "sharepoint", displayName: "Legal SharePoint" },
    ],
    onBrowse: async () => ENTRIES,
    onSelectFile: async () => {},
    onClose: () => {},
  },
} satisfies Meta<typeof ChatConnectorPickerDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Connections: Story = {};

function FromTriggerDemo(args: Story["args"]) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Cloud storage
      </Button>
      <ChatConnectorPickerDialog
        {...meta.args}
        {...args}
        open={open}
        onSelectFile={async () => setOpen(false)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const FromTrigger: Story = {
  args: { open: false },
  render: (args) => <FromTriggerDemo {...args} />,
};
