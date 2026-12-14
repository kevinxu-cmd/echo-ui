import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { MemoryRouter } from "react-router";

import type { PublishIdentity } from "~/components/library/publish-identity-body";

import { Button } from "~/components/ui/atoms/button";
import { AgentPublishDialog, type AgentPublishDialogProps } from "./agent-publish-dialog";

const READY = [
  { id: "name", label: "Name", met: true },
  { id: "prompt", label: "System prompt", met: true },
  { id: "model", label: "Model", met: true },
];

const PREVIOUS = {
  id: "a3",
  name: "Contract Analyst",
  sourceDraftId: "d1",
  sourceVersionId: "ver-3",
  ownedByUser: true,
  publishedByName: "you",
  publishedAt: Date.UTC(2026, 10, 13, 16, 2),
};

const REPUBLISH: PublishIdentity = {
  name: "Contract Analyst",
  versionLabel: "v4",
  clash: { kind: "republish", latest: PREVIOUS, count: 3 },
  previous: { label: "v3", publishedAt: PREVIOUS.publishedAt, usage: "14 chats" },
  siblingLabels: ["v3", "v2", "v1"],
  changes: [
    { kind: "model", from: "gemini/gemini-3.1-flash-lite", to: "gemini/gemini-3.1-pro" },
    { kind: "toolsAdded", tools: ["gmail.send"] },
    { kind: "prompt", added: 212, removed: 40 },
  ],
  sameName: null,
  suggestions: ["Contract Analyst (gemini-3.1-pro)"],
  schedule: null,
  canRename: true,
};

const SAME_NAME: PublishIdentity = {
  ...REPUBLISH,
  versionLabel: "v2",
  clash: { kind: "name", other: { ...PREVIOUS, id: "x9", sourceDraftId: "d9", ownedByUser: false, publishedByName: "Mei Lin" } },
  previous: null,
  siblingLabels: [],
  changes: null,
  sameName: {
    name: "Contract Analyst",
    publisher: "Mei Lin",
    publishedAt: Date.UTC(2026, 10, 10),
    facts: "claude-sonnet-4.5 · 40 chats",
    href: "#x9",
  },
};

const meta = {
  title: "Features/Agent/AgentPublishDialog",
  component: AgentPublishDialog,
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  args: {
    open: true,
    agentName: "Contract Analyst",
    readiness: READY,
    onPublish: () => {},
    onCancel: () => {},
  },
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof AgentPublishDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Ready: Story = {};

/** Requirements left: the checklist shows and Publish stays disabled. */
export const NotReady: Story = {
  args: {
    readiness: [
      { id: "name", label: "Name", met: true },
      { id: "prompt", label: "System prompt", met: false },
      { id: "anchors", label: "Alignment anchors", met: false },
    ],
  },
};

/** This draft was published before: what changed, and new version or separate variant. */
export const Republish: Story = {
  args: { identity: REPUBLISH },
};

/** An unrelated agent already has the name: a calm notice, with the name editable in place. */
export const SameName: Story = {
  args: { identity: SAME_NAME },
};

/** The publish request is in flight: nothing can dismiss the dialog. */
export const Publishing: Story = {
  args: { publishing: true },
};

function FromTriggerDemo(args: AgentPublishDialogProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Publish
      </Button>
      <AgentPublishDialog {...args} open={open} onPublish={() => setOpen(false)} onCancel={() => setOpen(false)} />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const FromTrigger: Story = {
  args: { open: false },
  render: (args) => <FromTriggerDemo {...args} />,
};
