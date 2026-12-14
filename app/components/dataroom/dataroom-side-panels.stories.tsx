import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomConnectorDirectory } from "./dataroom-connector-directory";
import { DataroomConnectorPanel } from "./dataroom-connector-panel";
import { DataroomCrawlPanel } from "./dataroom-crawl-panel";
import { DataroomQuickView } from "./dataroom-quick-view";
import { DataroomRagSettings } from "./dataroom-rag-settings";
import { STORY_CONNECTORS, STORY_FILES, STORY_FOLDERS } from "./dataroom-story-fixtures";

/**
 * The dataroom's right-hand panels and the connector directory, each on the
 * height the page gives it, for reviewing their controls in both themes.
 */
const meta = {
  title: "Features/Dataroom/SidePanels",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

const RAG_CONFIG = {
  settings: {
    chunking_method: "token" as const,
    target_tokens: 512,
    overlap_tokens: 64,
    embedding_provider: "openai",
    embedding_model: "text-embedding-3-small",
  },
};

const EMBEDDING_MODELS = [
  { id: "text-embedding-3-small", label: "text-embedding-3-small", provider: "openai" },
  { id: "text-embedding-3-large", label: "text-embedding-3-large", provider: "openai" },
  { id: "embed-v4.0", label: "embed-v4.0", provider: "cohere" },
];

export const ConnectorPanel: Story = {
  render: () => (
    <div className="flex h-[760px]">
      <DataroomConnectorPanel
        open
        onClose={() => {}}
        connectors={STORY_CONNECTORS}
        onConnect={() => {}}
        onConnectS3={() => {}}
        onDisconnect={() => {}}
      />
    </div>
  ),
};

export const CrawlPanel: Story = {
  render: () => (
    <div className="flex h-[640px]">
      <DataroomCrawlPanel open onClose={() => {}} folders={STORY_FOLDERS} onCrawl={() => {}} />
    </div>
  ),
};

export const RagSettings: Story = {
  render: () => (
    <div className="w-[328px]">
      <DataroomRagSettings config={RAG_CONFIG} embeddingModels={EMBEDDING_MODELS} onSave={() => {}} />
    </div>
  ),
};

export const QuickView: Story = {
  render: () => (
    <div className="relative h-[760px] w-[420px]">
      <DataroomQuickView
        resource={STORY_FILES[0]}
        folderFiles={[]}
        folders={STORY_FOLDERS}
        ragConfig={RAG_CONFIG}
        embeddingModels={EMBEDDING_MODELS}
        onRagSave={() => null}
        onOpenFull={() => {}}
        onResourceAction={() => {}}
        onClose={() => {}}
      />
    </div>
  ),
};

export const ConnectorDirectory: Story = {
  render: () => (
    <DataroomConnectorDirectory
      entries={[
        { type: "folder", id: "d-contracts", name: "Contracts", path: "/Contracts" },
        { type: "folder", id: "d-board", name: "Board decks", path: "/Board decks" },
        { type: "file", id: "d-msa", name: "Master services agreement.pdf", path: "/msa.pdf", kind: "pdf", bytes: 248_000, modifiedAt: "2026-10-12T09:00:00Z", mimeType: "application/pdf" },
        { type: "file", id: "d-plan", name: "Roadmap 2027.md", path: "/roadmap.md", kind: "md", bytes: 12_400, modifiedAt: "2026-10-18T09:00:00Z", mimeType: "text/markdown" },
        { type: "file", id: "d-form", name: "Intake form", path: "/intake", kind: "docx", bytes: 0, modifiedAt: "2026-10-02T09:00:00Z", mimeType: "application/vnd.google-apps.form" },
      ]}
      query=""
      sortByName={false}
      importedIds={new Set()}
      importingIds={new Set()}
      importFolderOptions={STORY_FOLDERS.map((folder) => ({ id: folder.id, label: `Organization / ${folder.name}` }))}
      suggestedImportFolderId="research"
      onOpenFolder={() => {}}
      onImport={() => {}}
      onImportFolder={() => {}}
      onUnsupported={() => {}}
    />
  ),
};
