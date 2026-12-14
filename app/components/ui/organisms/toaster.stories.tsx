import { useEffect } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../atoms/button";
import { Input } from "../atoms/input";
import { Modal, ModalBody, ModalClose, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from "./modal";
import { Toaster, toast } from "./toaster";
import { resetToasts, type ToastOptions } from "~/lib/toast-store";

const meta = {
  title: "Organisms/Toaster",
  component: Toaster,
  parameters: {
    docs: {
      description: {
        component:
          "Mounted once in `root.tsx`. `toast()` is a plain function, so any code anywhere can raise one without a provider, a hook, or a prop. Hover the stack to fan it out; drag a toast down to dismiss it.",
      },
    },
  },
} satisfies Meta<typeof Toaster>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Seeds a set of toasts on mount and clears them when the story unmounts. */
function Seeded({ seed }: { seed: () => void }) {
  useEffect(() => {
    resetToasts();
    seed();
    return () => resetToasts();
    // Seeding is a one-shot per story mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="h-[420px]">
      <Toaster />
    </div>
  );
}

const STICKY: ToastOptions = { duration: null };

export const Playground: Story = {
  render: () => (
    <div className="flex h-[420px] flex-wrap items-start gap-2">
      <Button size="sm" variant="outline" onClick={() => toast("Reconnecting…")}>
        Default
      </Button>
      <Button size="sm" variant="outline" onClick={() => toast.success("Draft saved")}>
        Success
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          toast.error("Run failed at Classify intent", {
            description: "Rate limit exceeded",
            ...STICKY,
          })
        }
      >
        Error
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() => toast.loading("Running Support Escalation", STICKY)}
      >
        Loading
      </Button>
      <Button size="sm" variant="outline" onClick={() => toast.dismiss()}>
        Clear
      </Button>
      <Toaster />
    </div>
  ),
};

export const Stack: Story = {
  name: "Stack (hover to expand)",
  render: () => (
    <Seeded
      seed={() => {
        toast.success("Draft saved", STICKY);
        toast("Link copied", STICKY);
        toast.error("Could not copy the link.", {
          description: "Select the values manually instead.",
          ...STICKY,
        });
      }}
    />
  ),
};

export const RunInProgress: Story = {
  render: () => (
    <Seeded
      seed={() =>
        toast.loading("Running Support Escalation", {
          description: "Step 3 of 7 · Classify intent",
          actions: [
            { label: "Stop", onClick: () => {}, variant: "quiet" },
            { label: "View trace", onClick: () => {} },
          ],
          ...STICKY,
        })
      }
    />
  ),
};

export const RunWaitingForApproval: Story = {
  render: () => (
    <Seeded
      seed={() =>
        toast.warning("Waiting for approval", {
          description: "Send refund · $240 to A. Chen",
          actions: [
            { label: "Reject", onClick: () => {}, variant: "quiet" },
            { label: "Approve", onClick: () => {} },
          ],
          ...STICKY,
        })
      }
    />
  ),
};

export const RunWaitingForUpload: Story = {
  render: () => (
    <Seeded
      seed={() =>
        toast.warning("Waiting for upload", {
          description: "File upload",
          actions: [
            { label: "Cancel", onClick: () => {}, variant: "quiet" },
            { label: "Upload", onClick: () => {} },
          ],
          ...STICKY,
        })
      }
    />
  ),
};

export const RunFailed: Story = {
  render: () => (
    <Seeded
      seed={() =>
        toast.error("Run failed at Classify intent", {
          description: "Rate limit exceeded",
          actions: [
            { label: "View trace", onClick: () => {}, variant: "quiet" },
            { label: "Resume", onClick: () => {} },
          ],
          ...STICKY,
        })
      }
    />
  ),
};

/** What `PriorityDriver` raises for a run nobody in this tab was watching. */
export const PriorityAlert: Story = {
  name: "Priority alert (single action)",
  render: () => (
    <Seeded
      seed={() =>
        toast.error("Workflow run failed", {
          description: "Store Knowledge Sync",
          actions: [{ label: "View run", onClick: () => {} }],
          ...STICKY,
        })
      }
    />
  ),
};

/** A bare title with one action keeps the action on the title's line, as Home's approve Undo does. */
export const InlineAction: Story = {
  name: "Inline action (undo)",
  render: () => (
    <Seeded
      seed={() =>
        toast("Approving Invoice follow-up", {
          actions: [{ label: "Undo", onClick: () => {} }],
          ...STICKY,
        })
      }
    />
  ),
};

export const CustomContent: Story = {
  name: "Custom content (dataroom ingest)",
  render: () => (
    <Seeded
      seed={() =>
        toast.custom(
          <div className="flex w-full flex-col gap-1.5 px-3 py-2.5">
            <p className="text-small font-medium text-[var(--text-primary)]">
              Processing 3 documents
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">Chunking · 2 of 3 complete</p>
          </div>,
          { duration: null, dismissible: false },
        )
      }
    />
  ),
};

/**
 * A toast raised by work done in a dialog. Pressing, swiping or dismissing it leaves the
 * dialog open; F8 reaches its action past the dialog's focus trap, and Escape goes back.
 */
export const OverADialog: Story = {
  name: "Over a dialog",
  render: () => (
    <>
      <Modal defaultOpen>
        <ModalContent size="sm">
          <ModalHeader>
            <ModalTitle>Team settings</ModalTitle>
            <ModalDescription>Press F8 to reach the toast, Escape to come back.</ModalDescription>
          </ModalHeader>
          <ModalBody>
            <Input aria-label="Team name" defaultValue="Renewals" />
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button variant="secondary">Close</Button>
            </ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <Seeded
        seed={() =>
          toast.success("Member removed", {
            actions: [{ label: "Undo", onClick: () => {}, keepOpen: true }],
            ...STICKY,
          })
        }
      />
    </>
  ),
};
