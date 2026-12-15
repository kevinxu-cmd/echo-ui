import type { Meta, StoryObj } from "@storybook/react-vite";

import { DataroomConnectorDirectory } from "./dataroom-connector-directory";
import { STORY_FOLDERS } from "./dataroom-story-fixtures";

const meta = {
  title: "Features/Dataroom/ConnectorDirectory",
  component: DataroomConnectorDirectory,
  args: {
    entries: [
      { type: "folder", id: "d-contracts", name: "Contracts", path: "/Contracts" },
      { type: "folder", id: "d-board", name: "Board decks", path: "/Board decks" },
      { type: "file", id: "d-msa", name: "Master services agreement.pdf", path: "/msa.pdf", kind: "pdf", bytes: 248_000, modifiedAt: "2026-10-12T09:00:00Z", mimeType: "application/pdf" },
      { type: "file", id: "d-plan", name: "Roadmap 2027.md", path: "/roadmap.md", kind: "md", bytes: 12_400, modifiedAt: "2026-10-18T09:00:00Z", mimeType: "text/markdown" },
      { type: "file", id: "d-form", name: "Intake form", path: "/intake", kind: "docx", bytes: 0, modifiedAt: "2026-10-02T09:00:00Z", mimeType: "application/vnd.google-apps.form" },
    ],
    query: "",
    sortByName: false,
    importedIds: new Set<string>(),
    importingIds: new Set<string>(),
    importFolderOptions: STORY_FOLDERS.map((folder) => ({ id: folder.id, label: `Organization / ${folder.name}` })),
    suggestedImportFolderId: "research",
    onOpenFolder: () => {},
    onImport: () => {},
    onImportFolder: () => {},
    onUnsupported: () => {},
  },
} satisfies Meta<typeof DataroomConnectorDirectory>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A connected drive's folders and files, ready to import. */
export const Default: Story = {};

/** One file already imported and one importing. */
export const Importing: Story = { args: { importedIds: new Set(["d-msa"]), importingIds: new Set(["d-plan"]) } };
