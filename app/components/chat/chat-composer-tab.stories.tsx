import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { MemoryRouter } from "react-router";

import {
  FULL_PERMISSIONS,
  type DataroomFile,
  type DataroomFolder,
} from "~/components/dataroom/dataroom-data";
import type { RerankLevel } from "~/lib/chat-setup-prefs";
import { useDataroomSelection } from "~/lib/use-dataroom-selection";
import { deriveDataroomBreadcrumb } from "./chat-dataroom-breadcrumb-core";
import { ChatComposerTab } from "./chat-composer-tab";

const ROOT_ID = "org-root";

const base = {
  description: "",
  owner: "Acme",
  visibility: "Org-wide",
  uploadedBy: "Ada Park",
  createdAt: "2026-09-01T09:00:00Z",
  addedAt: "2026-09-01T09:00:00Z",
  updatedAt: "2026-09-20T09:00:00Z",
  permissions: FULL_PERMISSIONS,
  pinned: false,
};

function folder(
  id: string,
  name: string,
  parentId: string | null,
  systemRole: DataroomFolder["systemRole"] = null,
): DataroomFolder {
  return {
    ...base,
    id,
    name,
    type: "folder",
    parentId,
    folderKind: systemRole ? "system" : "user",
    systemRole,
    documentCount: 0,
    folderCount: 0,
  };
}

function file(id: string, name: string, folderId: string): DataroomFile {
  return {
    ...base,
    id,
    name,
    type: "file",
    kind: name.endsWith(".xlsx") ? "spreadsheet" : name.endsWith(".md") ? "md" : "pdf",
    bytes: 120_000,
    folderId,
    folderIds: [folderId],
    hasStoredOriginal: true,
    hasPreviewPdf: false,
    content: "",
    pageCount: 12,
  };
}

const FOLDERS: DataroomFolder[] = [
  folder(ROOT_ID, "Acme", null, "org_root"),
  folder("finance", "Finance", ROOT_ID, "team_root"),
  folder("legal", "Legal", ROOT_ID, "team_root"),
  folder("mine", "My files", ROOT_ID, "user_personal_org"),
  folder("policies", "Policies", ROOT_ID),
  folder("q3", "Q3 close", "finance"),
  folder("board", "Board packs", "finance"),
  folder("regional", "Regional breakdowns", "q3"),
  folder("emea", "EMEA", "regional"),
  folder("contracts", "Contracts", "legal"),
  folder("empty", "Archive", "legal"),
];

const FILES: DataroomFile[] = [
  file("f1", "Q3 revenue bridge.xlsx", "q3"),
  file("f2", "Q3 variance commentary.pdf", "q3"),
  file("f3", "October board deck.pdf", "board"),
  file("f9", "EMEA revenue reconciliation workbook.xlsx", "emea"),
  file("f4", "Master services agreement.pdf", "contracts"),
  file("f5", "Vendor NDA template.pdf", "contracts"),
  file("f6", "Travel and expense policy.pdf", "policies"),
  file("f7", "Onboarding notes.md", "mine"),
  file("f8", "Company handbook.pdf", ROOT_ID),
];

/**
 * The tab wired the way `api.chat.tsx` wires it: one `useDataroomSelection`
 * owns the scope, and the breadcrumb is derived from it, so every click in the
 * picker moves the trigger's label exactly as it does in the app.
 */
function LiveTab({ initialWhole, includeIds }: { initialWhole: boolean; includeIds?: string[] }) {
  const dataroom = useDataroomSelection(FOLDERS, FILES, initialWhole, includeIds);
  const [rerankLevel, setRerankLevel] = useState<RerankLevel>("standard");
  const breadcrumb = useMemo(
    () =>
      deriveDataroomBreadcrumb({
        folders: FOLDERS,
        files: FILES,
        rootId: ROOT_ID,
        hasContext: dataroom.hasContext,
        whole: dataroom.whole,
        excludedCount: dataroom.excludedCount,
        documentCount: dataroom.scope.includeDocumentIds?.length ?? 0,
        includedFolderIds: dataroom.selection.includedFolderIds,
        includedFileIds: dataroom.selection.includedFileIds,
      }),
    [dataroom],
  );

  return (
    <div className="mx-auto mt-[420px] w-[720px]">
      {/* Stand-in for the composer card, which the tab tucks 12px behind. */}
      <div className="relative z-10 h-[112px] rounded-[20px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-elevation-1" />
      <ChatComposerTab
        breadcrumb={breadcrumb}
        mentionCount={0}
        rerankLevel={rerankLevel}
        onRerankLevelChange={setRerankLevel}
        onConnect={() => dataroom.setWhole(true)}
        onTurnOff={() => dataroom.setWhole(false)}
        picker={{
          folders: FOLDERS,
          files: FILES,
          rootId: ROOT_ID,
          onSelectAll: () => dataroom.setWhole(true),
          onDeselectAll: () => dataroom.setWhole(false),
          isFileSelected: dataroom.isFileSelected,
          folderState: dataroom.folderState,
          onToggleFile: dataroom.onToggleFile,
          onToggleFolder: dataroom.onToggleFolder,
        }}
      />
    </div>
  );
}

const meta = {
  title: "Features/Chat/ChatComposerTab",
  component: LiveTab,
  args: { initialWhole: true },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    ),
  ],
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof LiveTab>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Whole dataroom, the default for a new chat. */
export const Whole: Story = {};

/** A hand-picked scope: the breadcrumb names the shared folder path. */
export const Scoped: Story = { args: { initialWhole: false, includeIds: ["f1", "f2"] } };

/** Retrieval off: the label connects everything, the chevron opens the picker. */
export const Off: Story = { args: { initialWhole: false } };
