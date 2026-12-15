// A small Data Room tree for the pickers that load it themselves.
import { FULL_PERMISSIONS, type DataroomFile, type DataroomFolder } from "~/components/dataroom/dataroom-data";
import type { DataroomPickerData } from "~/routes/api.dataroom-picker";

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

function folder(id: string, name: string, parentId: string | null, systemRole: DataroomFolder["systemRole"] = null): DataroomFolder {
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
    kind: name.endsWith(".xlsx") ? "spreadsheet" : "pdf",
    bytes: 120_000,
    folderId,
    folderIds: [folderId],
    hasStoredOriginal: true,
    hasPreviewPdf: false,
    content: "",
    pageCount: 12,
  };
}

export const PICKER_DATA: DataroomPickerData = {
  rootId: ROOT_ID,
  folders: [
    folder(ROOT_ID, "Acme", null, "org_root"),
    folder("finance", "Finance", ROOT_ID, "team_root"),
    folder("legal", "Legal", ROOT_ID, "team_root"),
    folder("mine", "My files", ROOT_ID, "user_personal_org"),
    folder("q3", "Q3 close", "finance"),
  ],
  files: [
    file("f1", "Q3 revenue bridge.xlsx", "q3"),
    file("f2", "Master services agreement.pdf", "legal"),
    file("f3", "Company handbook.pdf", ROOT_ID),
  ],
};
