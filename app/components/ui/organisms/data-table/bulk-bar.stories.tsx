import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Archive, Trash2, UserCog } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Modal, ModalBody, ModalContent, ModalHeader, ModalTitle } from "~/components/ui/organisms/modal";
import { BulkBar, type BulkBarAction } from "./bulk-bar";

const ACTIONS: BulkBarAction[] = [
  {
    label: "Change role",
    icon: <UserCog className="size-4" strokeWidth={2} aria-hidden />,
    menuLabel: "Set role to",
    options: [
      { value: "admin", label: "Admin" },
      { value: "member", label: "Member" },
    ],
    onSelect: () => {},
  },
  { label: "Archive", icon: <Archive className="size-4" strokeWidth={2} aria-hidden />, onAction: () => {} },
  { label: "Remove", icon: <Trash2 className="size-4" strokeWidth={2} aria-hidden />, destructive: true, onAction: () => {} },
];

/** A scrolling list with a selection, the shape every BulkBar host has. */
function SelectableList() {
  const [count, setCount] = useState(3);
  return (
    <div className="h-[320px] overflow-y-auto rounded-[12px] border border-solid border-border-subtle">
      <div className="flex flex-col gap-2 p-4">
        <Button variant="outline" size="sm" className="self-start" onClick={() => setCount((n) => (n ? 0 : 3))}>
          {count ? "Clear selection" : "Select three"}
        </Button>
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} className="rounded-[8px] bg-[var(--bg-secondary)] px-3 py-2 text-small text-[var(--text-secondary)]">
            Row {index + 1}
          </div>
        ))}
        <BulkBar count={count} keys={["1", "2", "3"]} actions={ACTIONS} onClear={() => setCount(0)} />
      </div>
    </div>
  );
}

function Harness({ inDialog }: { inDialog: boolean }) {
  if (!inDialog) {
    return (
      <div className="w-[640px]">
        <SelectableList />
      </div>
    );
  }
  return (
    <Modal open>
      <ModalContent size="lg">
        <ModalHeader>
          <ModalTitle>Members</ModalTitle>
        </ModalHeader>
        <ModalBody className="pb-5">
          <SelectableList />
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}

const meta = {
  title: "Organisms/DataTable/BulkBar",
  component: Harness,
  args: { inDialog: false },
} satisfies Meta<typeof Harness>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Floats at the bottom-centre of the list's scroll viewport, portalled to the page. */
export const OnPage: Story = {};

/** Inside a modal it portals into the dialog panel instead, so it stays clickable and in the focus trap. */
export const InDialog: Story = { args: { inDialog: true } };
