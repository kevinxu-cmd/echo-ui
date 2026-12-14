import { useEffect, useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { GitBranch, GitFork, KeyRound, MoreHorizontal, Pencil, Sparkles, Trash2, UserMinus } from "lucide-react";

import { Button } from "../atoms/button";
import { Input } from "../atoms/input";
import { Text } from "../atoms/text";
import { Menu, MenuContent, MenuItem, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger } from "../molecules/menu";
import { ConfirmDialog } from "./confirm-dialog";
import {
  Modal,
  ModalBody,
  ModalClose,
  ModalCloseButton,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
  type ModalContentProps,
} from "./modal";

const meta = {
  title: "Organisms/Modal",
  component: Modal,
} satisfies Meta<typeof Modal>;
export default meta;

type Story = StoryObj<typeof meta>;

// Every story opens on load so each configuration is visible (and screenshot-able)
// without interaction; the trigger stays so reopening after a close works.

export const Default: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Rename agent</ModalTitle>
          <ModalDescription>Give this agent a clear, memorable name.</ModalDescription>
        </ModalHeader>
        <ModalBody>
          <Input aria-label="Agent name" defaultValue="Renewal Risk Analyst" />
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">Cancel</Button>
          </ModalClose>
          <Button>Save</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

/** The dominant hand-built look: a 36px icon tile beside the title. */
export const WithIcon: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent size="sm">
        <ModalHeader icon={GitFork}>
          <ModalTitle>Fork Renewal Risk Analyst?</ModalTitle>
          <ModalDescription>
            Forking makes an editable copy in your library. The original agent is not changed.
          </ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">Cancel</Button>
          </ModalClose>
          <Button>Fork agent</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

export const DestructiveIcon: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button variant="destructive">Remove member</Button>
      </ModalTrigger>
      <ModalContent size="sm">
        <ModalHeader icon={UserMinus} tone="destructive">
          <ModalTitle>Remove Ada Lovelace?</ModalTitle>
          <ModalDescription>They lose access to every team and agent in this workspace.</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">Cancel</Button>
          </ModalClose>
          <Button variant="destructive">Remove</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

export const WarningIcon: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent size="sm">
        <ModalHeader icon={GitBranch} tone="warning">
          <ModalTitle>This draft has newer changes</ModalTitle>
          <ModalDescription>Versions saved after this one would be replaced.</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">Cancel</Button>
          </ModalClose>
          <Button>Start a new draft</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

/** Header controls sit between the title and the close button. */
export const HeaderActions: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent size="lg">
        <ModalHeader
          icon={KeyRound}
          actions={
            <Button variant="outline" size="sm" leftIcon={<Sparkles className="size-4" strokeWidth={2} aria-hidden />}>
              Improve text reading
            </Button>
          }
        >
          <ModalTitle>Extracted text</ModalTitle>
          <ModalDescription>MSA 2026 - Fabrikam.pdf · Page 3 of 12</ModalDescription>
        </ModalHeader>
        <ModalBody>
          <Text color="secondary">The page image and its editable text sit here.</Text>
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button>Done</Button>
          </ModalClose>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

function SizedModal({ size }: { size: NonNullable<ModalContentProps["size"]> }) {
  return (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button variant="outline">Open {size}</Button>
      </ModalTrigger>
      <ModalContent size={size}>
        <ModalHeader>
          <ModalTitle>Size {size}</ModalTitle>
          <ModalDescription>The panel caps at this size&apos;s width and shrinks to 16px gutters on a phone.</ModalDescription>
        </ModalHeader>
        <ModalBody>
          <Text color="secondary">Body content.</Text>
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">Close</Button>
          </ModalClose>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export const SizeXs: Story = { render: () => <SizedModal size="xs" /> };
export const SizeSm: Story = { render: () => <SizedModal size="sm" /> };
export const SizeMd: Story = { render: () => <SizedModal size="md" /> };
export const SizeLg: Story = { render: () => <SizedModal size="lg" /> };
export const SizeXl: Story = { render: () => <SizedModal size="xl" /> };

/** Past the 85vh cap only the body scrolls, under the house edge fade. */
export const LongBody: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent>
        <ModalHeader icon={KeyRound}>
          <ModalTitle>Crawl failures</ModalTitle>
          <ModalDescription>40 pages could not be read on the last crawl.</ModalDescription>
        </ModalHeader>
        <ModalBody>
          <ul className="flex flex-col gap-2">
            {Array.from({ length: 40 }, (_, i) => (
              <li key={i} className="rounded-[10px] bg-[var(--bg-secondary)] px-3 py-2 text-small text-[var(--text-secondary)]">
                https://docs.example.com/guides/page-{i + 1} returned 404
              </li>
            ))}
          </ul>
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button>Done</Button>
          </ModalClose>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

export const FooterWithoutDivider: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent size="xs">
        <ModalHeader>
          <ModalTitle>Discard changes?</ModalTitle>
          <ModalDescription>Your edits to this step will be lost.</ModalDescription>
        </ModalHeader>
        <ModalFooter divider={false}>
          <ModalClose asChild>
            <Button variant="secondary">Keep editing</Button>
          </ModalClose>
          <Button variant="destructive">Discard</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

export const HideClose: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button variant="outline">No close button</Button>
      </ModalTrigger>
      <ModalContent hideClose size="xs">
        <ModalHeader>
          <ModalTitle>Footer owns dismissal</ModalTitle>
          <ModalDescription>The top-right close button is hidden, so the title runs full width.</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <ModalClose asChild>
            <Button>Got it</Button>
          </ModalClose>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

/**
 * No ModalHeader: the panel lays out its own bar and places the close button itself.
 * The file name is still the ModalTitle, so the dialog keeps its accessible name.
 */
export const Headerless: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button variant="outline">Open preview</Button>
      </ModalTrigger>
      <ModalContent size="lg" hideClose>
        <div className="flex items-center justify-between border-b border-solid border-border-subtle px-4 py-3">
          <ModalTitle className="truncate text-body font-medium">invoice-2026-10.png</ModalTitle>
          <ModalCloseButton />
        </div>
        <div className="flex h-[320px] items-center justify-center bg-[var(--bg-secondary)]">
          <Text color="muted">Preview</Text>
        </div>
      </ModalContent>
    </Modal>
  ),
};

/** Escape, an outside press and the X are all ignored while busy; the caller disables the footer. */
export const Busy: Story = {
  render: () => (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent size="sm" busy>
        <ModalHeader icon={GitFork}>
          <ModalTitle>Forking agent</ModalTitle>
          <ModalDescription>Copying 12 versions into your library.</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <Button variant="secondary" disabled>
            Cancel
          </Button>
          <Button isLoading>Fork agent</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  ),
};

function InitialFocusDemo() {
  const confirmRef = useRef<HTMLButtonElement>(null);
  return (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open modal</Button>
      </ModalTrigger>
      <ModalContent size="sm" initialFocus={confirmRef}>
        <ModalHeader>
          <ModalTitle>Create draft?</ModalTitle>
          <ModalDescription>Focus starts on the primary action instead of the first button.</ModalDescription>
        </ModalHeader>
        <ModalFooter>
          <ModalClose asChild>
            <Button variant="secondary">Cancel</Button>
          </ModalClose>
          <Button ref={confirmRef}>Create draft</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export const InitialFocus: Story = { render: () => <InitialFocusDemo /> };

function NestedDemo() {
  const [childOpen, setChildOpen] = useState(true);
  return (
    <Modal defaultOpen>
      <ModalTrigger asChild>
        <Button>Open settings</Button>
      </ModalTrigger>
      <ModalContent>
        <ModalHeader>
          <ModalTitle>Team settings</ModalTitle>
          <ModalDescription>Members and permissions for the Renewals team.</ModalDescription>
        </ModalHeader>
        <ModalBody>
          <Button variant="outline" onClick={() => setChildOpen(true)}>
            Delete team
          </Button>
        </ModalBody>
        <ModalFooter>
          <ModalClose asChild>
            <Button>Done</Button>
          </ModalClose>
        </ModalFooter>
        <Modal open={childOpen} onOpenChange={setChildOpen}>
          <ModalContent size="xs">
            <ModalHeader icon={Trash2} tone="destructive">
              <ModalTitle>Delete Renewals?</ModalTitle>
              <ModalDescription>Escape closes this dialog only; the settings stay open beneath it.</ModalDescription>
            </ModalHeader>
            <ModalFooter>
              <ModalClose asChild>
                <Button variant="secondary">Cancel</Button>
              </ModalClose>
              <Button variant="destructive">Delete</Button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      </ModalContent>
    </Modal>
  );
}

export const Nested: Story = { render: () => <NestedDemo /> };

const AGENTS = ["Support Triage", "Contract Reviewer", "Renewal Risk Analyst"];

/**
 * A rename Modal and a ConfirmDialog opened from inside "View all" but mounted beside it,
 * the way the libraries wire them; the confirm only exists while a delete is pending.
 * A press or Escape in the top dialog closes that one only.
 */
function StackedSiblingsDemo() {
  const [open, setOpen] = useState(true);
  const [renameOpen, setRenameOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  // The confirm opens a commit after View all, as a click would: two modals mounted in the
  // same commit each aria-hide the other.
  useEffect(() => setPendingDelete(AGENTS[0]), []);
  return (
    <>
      <Button onClick={() => setOpen(true)}>View all</Button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent size="lg">
          <ModalHeader>
            <ModalTitle>All agents</ModalTitle>
            <ModalDescription>{AGENTS.length} agents in this workspace.</ModalDescription>
          </ModalHeader>
          <ModalBody>
            <ul className="flex flex-col gap-2">
              {AGENTS.map((name) => (
                <li
                  key={name}
                  className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--bg-secondary)] py-2 pl-3 pr-2 text-body text-[var(--text-primary)]"
                >
                  {name}
                  <Menu>
                    <MenuTrigger asChild>
                      <Button variant="outline" size="icon-sm" aria-label={`${name} actions`}>
                        <MoreHorizontal aria-hidden className="size-4" strokeWidth={2} />
                      </Button>
                    </MenuTrigger>
                    <MenuContent align="end">
                      <MenuItem icon={<Pencil aria-hidden />} onSelect={() => setRenameOpen(true)}>
                        Rename
                      </MenuItem>
                      <MenuItem icon={<Trash2 aria-hidden />} destructive onSelect={() => setPendingDelete(name)}>
                        Delete
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                </li>
              ))}
            </ul>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button>Done</Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Modal open={renameOpen} onOpenChange={setRenameOpen}>
        <ModalContent size="sm">
          <ModalHeader>
            <ModalTitle>Rename agent</ModalTitle>
            <ModalDescription>Names show in every chat that uses this agent.</ModalDescription>
          </ModalHeader>
          <ModalBody>
            <Input aria-label="Agent name" defaultValue="Support Triage" />
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="secondary">Cancel</Button>
            </ModalClose>
            <ModalClose asChild>
              <Button>Save</Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {pendingDelete ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => (next ? undefined : setPendingDelete(null))}
          tone="destructive"
          icon={Trash2}
          title="Delete agent?"
          description={`Delete ${pendingDelete}? Chats pinned to it lose the agent. This can't be undone.`}
          confirmLabel="Delete agent"
          onConfirm={() => {}}
        />
      ) : null}
    </>
  );
}

export const StackedSiblings: Story = { render: () => <StackedSiblingsDemo /> };

/** Dialogs opened from menu rows hand focus back to the "..." trigger, the rows being gone. */
function FromMenuDemo() {
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <Menu defaultOpen>
        <MenuTrigger asChild>
          <Button variant="outline" size="icon-sm" aria-label="Support Triage actions">
            <MoreHorizontal aria-hidden className="size-4" strokeWidth={2} />
          </Button>
        </MenuTrigger>
        <MenuContent align="start">
          <MenuItem icon={<Pencil aria-hidden />} onSelect={() => setRenameOpen(true)}>
            Rename
          </MenuItem>
          <MenuSub>
            <MenuSubTrigger>More</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem icon={<Trash2 aria-hidden />} destructive onSelect={() => setDeleting(true)}>
                Delete
              </MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuContent>
      </Menu>
      <Modal open={renameOpen} onOpenChange={setRenameOpen}>
        <ModalContent size="sm">
          <ModalHeader>
            <ModalTitle>Rename agent</ModalTitle>
            <ModalDescription>Names show in every chat that uses this agent.</ModalDescription>
          </ModalHeader>
          <ModalBody>
            <Input aria-label="Agent name" defaultValue="Support Triage" />
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="secondary">Cancel</Button>
            </ModalClose>
            <ModalClose asChild>
              <Button>Save</Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => (next ? undefined : setDeleting(false))}
          tone="destructive"
          icon={Trash2}
          title="Delete agent?"
          description="Delete Support Triage? Chats pinned to it lose the agent. This can't be undone."
          confirmLabel="Delete agent"
          onConfirm={() => {}}
        />
      ) : null}
    </>
  );
}

export const FromMenu: Story = { render: () => <FromMenuDemo /> };
