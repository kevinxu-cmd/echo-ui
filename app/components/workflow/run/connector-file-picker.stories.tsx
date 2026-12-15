import type { Meta, StoryObj } from "@storybook/react-vite";

import { ConnectorFilePicker, type BrowseEntry } from "./connector-file-picker";

function entry(name: string, path: string, isFolder = false): BrowseEntry {
  return {
    fileId: path,
    name,
    path,
    mimeType: isFolder ? "application/vnd.google-apps.folder" : "application/pdf",
    sizeBytes: isFolder ? 0 : 248_000,
    isFolder,
  };
}

const TREE: Record<string, BrowseEntry[]> = {
  "": [entry("Invoices", "/Invoices", true), entry("Contracts", "/Contracts", true), entry("Rate card 2026.pdf", "/Rate card 2026.pdf")],
  "/Invoices": [entry("invoice-4471.pdf", "/Invoices/invoice-4471.pdf"), entry("invoice-4472.pdf", "/Invoices/invoice-4472.pdf")],
  "/Contracts": [entry("Master services agreement.pdf", "/Contracts/Master services agreement.pdf")],
};

const meta = {
  title: "Features/Workflow/Run/ConnectorFilePicker",
  component: ConnectorFilePicker,
  args: {
    connections: [
      { id: "c-drive", provider: "google_drive", displayName: "Google Drive", canSave: true },
      { id: "c-onedrive", provider: "onedrive", displayName: "OneDrive" },
    ],
    onBrowse: async (_connectionId: string, path: string) => TREE[path] ?? [],
    onSelectFile: async () => {},
    onClose: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-[380px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ConnectorFilePicker>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Picking a file from a connected app for a run: choose the app, then browse its folders. */
export const PickFile: Story = {};

/** Picking the folder a download step saves into. */
export const PickFolder: Story = { args: { onSelectFile: undefined, onSelectFolder: async () => {} } };
