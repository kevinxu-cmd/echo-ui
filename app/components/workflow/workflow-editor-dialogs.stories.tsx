import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { Button } from "~/components/ui/atoms/button";
import type { BrowseEntry, ConnectorConnection } from "~/components/workflow/run/connector-file-picker";
import { PreRunFileDialog, WebhookUrlMintedDialog, WorkflowPublishDialog } from "./workflow-editor-dialogs";

const noop = () => {};

const CONNECTIONS: ConnectorConnection[] = [
  { id: "c1", provider: "google_drive", displayName: "Finance shared drive" },
  { id: "c2", provider: "sharepoint", displayName: "Legal SharePoint" },
];

const ENTRIES: BrowseEntry[] = [
  { fileId: "f1", name: "Q3 invoices", path: "/Q3 invoices", mimeType: "folder", sizeBytes: 0, isFolder: true },
  { fileId: "f2", name: "msa-acme-2026.pdf", path: "/msa-acme-2026.pdf", mimeType: "application/pdf", sizeBytes: 482_113, isFolder: false },
  { fileId: "f3", name: "rate-card.xlsx", path: "/rate-card.xlsx", mimeType: "application/vnd.ms-excel", sizeBytes: 38_912, isFolder: false },
];

const browse = async () => ENTRIES;
const selectFile = async () => {};

const WEBHOOK_URL = "https://api.example.com/workflows/webhooks/execute";
const WEBHOOK_SECRET = "whk_7f3c2a91b04e4d8b9c6f1a2e5d7b3f9a";

const meta = {
  title: "Features/Workflow/WorkflowEditorDialogs",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

export const Publish: Story = {
  render: () => <WorkflowPublishDialog open workflowName="Invoice triage" publishing={false} errors={[]} onPublish={noop} onCancel={noop} />,
};

/** An unnamed draft cannot publish; the reason sits above the disabled button. */
export const PublishMissingName: Story = {
  render: () => <WorkflowPublishDialog open workflowName="" publishing={false} errors={[]} onPublish={noop} onCancel={noop} />,
};

/** The server's strict-DAG check refused the publish. */
export const PublishWithErrors: Story = {
  render: () => (
    <WorkflowPublishDialog
      open
      workflowName="Invoice triage"
      publishing={false}
      errors={[
        "Step \"Extract totals\" has no incoming edge.",
        "Step \"Notify finance\" needs an agent.",
        "The trigger is not connected to any step.",
      ]}
      onPublish={noop}
      onCancel={noop}
    />
  ),
};

export const Publishing: Story = {
  render: () => <WorkflowPublishDialog open workflowName="Invoice triage" publishing errors={[]} onPublish={noop} onCancel={noop} />,
};

/** A draft's first webhook secret, shown once. */
export const WebhookMintedDraft: Story = {
  render: () => (
    <WebhookUrlMintedDialog url={WEBHOOK_URL} secret={WEBHOOK_SECRET} copied={false} mode="draft" onCopy={noop} onClose={noop} />
  ),
};

/** Publishing a webhook workflow minted its live secret; closing continues to the workflow. */
export const WebhookMintedPublish: Story = {
  render: () => (
    <WebhookUrlMintedDialog url={WEBHOOK_URL} secret={WEBHOOK_SECRET} copied mode="publish" onCopy={noop} onClose={noop} />
  ),
};

/** Before a run of a file-upload workflow: pick a local file or one from connected storage. */
export const PreRunFile: Story = {
  render: () => (
    <PreRunFileDialog
      open
      connections={CONNECTIONS}
      onBrowse={browse}
      onChooseLocal={noop}
      onSelectFile={selectFile}
      onClose={noop}
    />
  ),
};

function PreRunFromTriggerDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Run
      </Button>
      <PreRunFileDialog
        open={open}
        connections={CONNECTIONS}
        onBrowse={browse}
        onChooseLocal={() => setOpen(false)}
        onSelectFile={async () => setOpen(false)}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const PreRunFromTrigger: Story = { render: () => <PreRunFromTriggerDemo /> };

function PublishFromTriggerDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Publish
      </Button>
      <WorkflowPublishDialog
        open={open}
        workflowName="Invoice triage"
        publishing={false}
        errors={[]}
        onPublish={() => setOpen(false)}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}

/** Opened from a button, so closing it plays the exit and hands focus back. */
export const PublishFromTrigger: Story = { render: () => <PublishFromTriggerDemo /> };
