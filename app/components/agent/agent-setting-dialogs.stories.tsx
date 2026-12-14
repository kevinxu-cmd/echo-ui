import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import {
  AgentAbandonConfirm,
  ScopeChangeConfirm,
  UnsavedChangesDialog,
  VersionConflictDialog,
} from "./agent-setting-dialogs";

const noop = () => {};

const meta = {
  title: "Features/Agent/AgentSettingDialogs",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Discarding the draft's uncommitted changes. */
export const AbandonConfirm: Story = {
  render: () => <AgentAbandonConfirm open agentName="Contract Analyst" onConfirm={noop} onCancel={noop} />,
};

function AbandonFromTriggerDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Discard changes
      </Button>
      <AgentAbandonConfirm
        open={open}
        agentName="Contract Analyst"
        onConfirm={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const AbandonFromTrigger: Story = { render: () => <AbandonFromTriggerDemo /> };

/** Leaving the editor with unsaved changes (the route blocker). */
export const UnsavedChanges: Story = {
  render: () => <UnsavedChangesDialog onLeave={noop} onStay={noop} />,
};

/** Saving over versions someone else committed after this one. */
export const VersionConflict: Story = {
  render: () => <VersionConflictDialog open onOverwrite={noop} onNewDraft={noop} onCancel={noop} />,
};

/** Visibility applies to every version in the draft, so it asks first. */
export const ScopeChange: Story = {
  render: () => <ScopeChangeConfirm open saving={false} onConfirm={noop} onCancel={noop} />,
};

/** A previous visibility save is still in flight. */
export const ScopeChangeSaving: Story = {
  render: () => <ScopeChangeConfirm open saving onConfirm={noop} onCancel={noop} />,
};
