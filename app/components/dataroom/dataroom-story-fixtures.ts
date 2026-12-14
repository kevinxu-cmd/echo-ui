/**
 * Dataroom resources for stories. Every file renders its thumbnail from
 * inline content or a kind icon, never from a network preview, so a story
 * loads with no requests and no console errors.
 */
import type {
  DataroomConnector,
  DataroomFile,
  DataroomFileKind,
  DataroomFolder,
  DataroomPermissions,
} from "./dataroom-data";

export const ALL_PERMISSIONS: DataroomPermissions = { canEdit: true, canDelete: true, canMove: true, canShare: true };

const BASE = {
  description: "",
  owner: "Dana Reyes",
  visibility: "Org-wide",
  uploadedBy: "Dana Reyes",
  createdAt: "2026-09-02T10:00:00Z",
  addedAt: "2026-09-02T10:00:00Z",
  updatedAt: "2026-09-02T10:00:00Z",
  permissions: ALL_PERMISSIONS,
  pinned: false,
};

export function storyFolder(id: string, name: string, documentCount = 4): DataroomFolder {
  return {
    ...BASE,
    id,
    type: "folder",
    name,
    parentId: "org-root",
    folderKind: "user",
    systemRole: null,
    documentCount,
    folderCount: 0,
  };
}

export function storyFile(
  id: string,
  name: string,
  kind: DataroomFileKind = "md",
  content = "",
  folderId = "legal",
): DataroomFile {
  return {
    ...BASE,
    id,
    type: "file",
    name,
    kind,
    bytes: 48_213,
    folderId,
    folderIds: [folderId],
    hasStoredOriginal: false,
    hasPreviewPdf: false,
    content,
    pageCount: null,
  };
}

export const STORY_FOLDERS: DataroomFolder[] = [
  storyFolder("legal", "Legal", 6),
  storyFolder("research", "Research", 3),
  storyFolder("finance", "Finance", 8),
  storyFolder("customer-calls", "Customer calls", 12),
  storyFolder("onboarding", "Onboarding", 2),
  storyFolder("security-reviews", "Security reviews", 5),
];

const MEMO = "# Quarterly memo\n\nRevenue grew in every region this quarter, led by the enterprise segment.\n\n## Highlights\n\n- Renewals held at 96%\n- Two new logistics customers\n- Support backlog cleared";

export const STORY_FILES: DataroomFile[] = [
  storyFile("f-memo", "Q3 board memo.md", "md", MEMO),
  storyFile("f-contract", "Master services agreement.pdf", "pdf"),
  storyFile("f-pricing", "Pricing model.csv", "spreadsheet", "Plan,Seats,Price\nTeam,10,490\nBusiness,50,1950\nEnterprise,250,8900"),
  storyFile("f-notes", "Customer call notes.md", "md", "# Call notes\n\nThey want SSO before the pilot and a weekly export of the audit log."),
  storyFile("f-diagram", "Architecture diagram.png", "image"),
  storyFile("f-config", "ingest-config.json", "json", "{ \"chunking\": \"token\" }"),
  storyFile("f-policy", "Security policy.md", "md", "# Security policy\n\nAll production access is reviewed quarterly."),
  storyFile("f-terms", "Order form terms.pdf", "pdf"),
];

export const STORY_CONNECTORS: DataroomConnector[] = [
  {
    ...BASE,
    id: "c-drive",
    type: "connector",
    name: "Google Drive",
    provider: "google-drive",
    account: "ops@northwind.example",
    status: "connected",
    lastSyncedAt: "2026-10-20T08:00:00Z",
  },
  {
    ...BASE,
    id: "c-sharepoint",
    type: "connector",
    name: "SharePoint",
    provider: "sharepoint",
    account: "northwind.sharepoint.com",
    status: "needs-auth",
    lastSyncedAt: "2026-10-01T08:00:00Z",
  },
];
