import i18n from "i18next";
import { describe, expect, it } from "vitest";

import zhCommon from "../../../public/locales/zh-TW/common.json";
import {
  buildBulkFolderMoveOptions,
  buildBulkFolderShareOptions,
  buildFolderImportOptions,
  buildFolderMoveOptions,
  bulkBlockedReasons,
  bulkResultMessage,
  bulkSelectionEligibility,
  buildUiFolderTrail,
  dataroomTimestamp,
  describeResourceSelection,
  pruneNestedSelection,
  documentDownloadUrl,
  documentPreviewMode,
  fileKindFromName,
  formatDataroomDate,
  lockedExtension,
  mergeFetchedFiles,
  previewSectionItems,
  ragIngestionAffectingChange,
  teamPersonalFolders,
  type DataroomFile,
  type DataroomFolder,
  type DataroomPermissions,
  type RagSettings,
  uiParentFolderId,
} from "./dataroom-data";

const sampleRagSettings: RagSettings = {
  chunking_method: "token",
  target_tokens: 512,
  overlap_tokens: 200,
  embedding_provider: "openai",
  embedding_model: "openai/text-embedding-3-large",
};

describe("buildFolderImportOptions", () => {
  it("builds breadcrumb labels sorted alphabetically", () => {
    const folders = [
      {
        id: "b",
        type: "folder" as const,
        parentId: "a",
        name: "Deals",
        folderKind: "user" as const,
        systemRole: null,
        description: "",
        owner: "-",
        visibility: "Org-wide",
        uploadedBy: "-",
        createdAt: "",
        addedAt: "",
        updatedAt: "",
        permissions: { canEdit: true, canDelete: true, canMove: true, canShare: true },
        pinned: false,
        documentCount: 0,
        folderCount: 0,
      },
      {
        id: "a",
        type: "folder" as const,
        parentId: "org-root",
        name: "Legal",
        folderKind: "user" as const,
        systemRole: null,
        description: "",
        owner: "-",
        visibility: "Org-wide",
        uploadedBy: "-",
        createdAt: "",
        addedAt: "",
        updatedAt: "",
        permissions: { canEdit: true, canDelete: true, canMove: true, canShare: true },
        pinned: false,
        documentCount: 0,
        folderCount: 0,
      },
    ];
    expect(buildFolderImportOptions(folders)).toEqual([
      { id: "a", label: "Legal" },
      { id: "b", label: "Legal / Deals" },
    ]);
  });

  it("skips org root in labels for dataroom-root personal folders", () => {
    const folders = [
      {
        id: "org-root",
        type: "folder" as const,
        parentId: null,
        name: "Elliot Lin",
        folderKind: "system" as const,
        systemRole: "org_root" as const,
        description: "",
        owner: "-",
        visibility: "Org-wide",
        uploadedBy: "-",
        createdAt: "",
        addedAt: "",
        updatedAt: "",
        permissions: { canEdit: false, canDelete: false, canMove: false, canShare: false },
        pinned: false,
        documentCount: 0,
        folderCount: 0,
      },
      {
        id: "personal",
        type: "folder" as const,
        parentId: "org-root",
        name: "alice@co.com",
        folderKind: "system" as const,
        systemRole: "user_personal_org" as const,
        description: "",
        owner: "-",
        visibility: "Personal",
        uploadedBy: "-",
        createdAt: "",
        addedAt: "",
        updatedAt: "",
        permissions: { canEdit: false, canDelete: false, canMove: false, canShare: false },
        pinned: false,
        documentCount: 0,
        folderCount: 0,
      },
      {
        id: "nested",
        type: "folder" as const,
        parentId: "personal",
        name: "Drafts",
        folderKind: "user" as const,
        systemRole: null,
        description: "",
        owner: "-",
        visibility: "Personal",
        uploadedBy: "-",
        createdAt: "",
        addedAt: "",
        updatedAt: "",
        permissions: { canEdit: true, canDelete: true, canMove: true, canShare: true },
        pinned: false,
        documentCount: 0,
        folderCount: 0,
      },
    ];
    expect(buildFolderImportOptions(folders)).toEqual([
      { id: "personal", label: "alice@co.com" },
      { id: "nested", label: "alice@co.com / Drafts" },
      { id: "org-root", label: "Elliot Lin" },
    ]);
  });
});

describe("dataroom folder navigation", () => {
  const orgRoot = {
    id: "org-root",
    type: "folder" as const,
    parentId: null,
    name: "Elliot Lin",
    folderKind: "system" as const,
    systemRole: "org_root" as const,
    description: "",
    owner: "-",
    visibility: "Org-wide",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    permissions: { canEdit: false, canDelete: false, canMove: false, canShare: false },
    pinned: false,
    documentCount: 0,
        folderCount: 0,
  };
  const teamRoot = {
    id: "team-root",
    type: "folder" as const,
    parentId: "org-root",
    name: "Sales",
    folderKind: "system" as const,
    systemRole: "team_root" as const,
    description: "",
    owner: "-",
    visibility: "Team only",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    permissions: { canEdit: false, canDelete: false, canMove: false, canShare: false },
    pinned: false,
    documentCount: 0,
        folderCount: 0,
  };
  const personalOrg = {
    id: "personal-org",
    type: "folder" as const,
    parentId: "org-root",
    name: "alice@co.com",
    folderKind: "system" as const,
    systemRole: "user_personal_org" as const,
    description: "",
    owner: "-",
    visibility: "Personal",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    permissions: { canEdit: false, canDelete: false, canMove: false, canShare: false },
    pinned: false,
    documentCount: 0,
        folderCount: 0,
  };
  const personalTeam = {
    id: "personal-team",
    type: "folder" as const,
    parentId: "team-root",
    name: "alice@co.com",
    folderKind: "system" as const,
    systemRole: "user_personal_team" as const,
    description: "",
    owner: "-",
    visibility: "Personal",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    permissions: { canEdit: false, canDelete: false, canMove: false, canShare: false },
    pinned: false,
    documentCount: 0,
        folderCount: 0,
  };
  const folders = [orgRoot, teamRoot, personalOrg, personalTeam];

  it("hides org root parent for dataroom-root system folders", () => {
    expect(uiParentFolderId(personalOrg, folders, orgRoot.id)).toBeNull();
    expect(uiParentFolderId(teamRoot, folders, orgRoot.id)).toBeNull();
    expect(uiParentFolderId(personalTeam, folders, orgRoot.id)).toBe("team-root");
  });

  it("builds UI trails for personal and team folders", () => {
    expect(buildUiFolderTrail(folders, personalOrg, orgRoot.id).map((f) => f.name)).toEqual([
      "alice@co.com",
    ]);
    expect(buildUiFolderTrail(folders, personalTeam, orgRoot.id).map((f) => f.name)).toEqual([
      "Sales",
      "alice@co.com",
    ]);
  });

  it("lists team personal folders under a team root", () => {
    expect(teamPersonalFolders(folders, teamRoot.id)).toEqual([personalTeam]);
  });
});

describe("previewSectionItems", () => {
  it.each([
    [["a", "b"], { visible: ["a", "b"], hasMore: false, total: 2 }],
    [["a", "b", "c", "d", "e", "f", "g"], { visible: ["a", "b", "c", "d", "e"], hasMore: true, total: 7 }],
  ])("caps the grid preview at five (%j)", (items, expected) => {
    expect(previewSectionItems(items)).toEqual(expected);
  });
});

describe("buildFolderMoveOptions", () => {
  const folders = [
    {
      id: "root-child",
      type: "folder" as const,
      parentId: "org-root",
      name: "Legal",
      folderKind: "user" as const,
      systemRole: null,
      description: "",
      owner: "-",
      visibility: "Org-wide",
      uploadedBy: "-",
      createdAt: "",
      addedAt: "",
      updatedAt: "",
      permissions: { canEdit: true, canDelete: true, canMove: true, canShare: true },
      pinned: false,
      documentCount: 0,
        folderCount: 0,
    },
    {
      id: "nested",
      type: "folder" as const,
      parentId: "root-child",
      name: "Deals",
      folderKind: "user" as const,
      systemRole: null,
      description: "",
      owner: "-",
      visibility: "Org-wide",
      uploadedBy: "-",
      createdAt: "",
      addedAt: "",
      updatedAt: "",
      permissions: { canEdit: true, canDelete: true, canMove: true, canShare: true },
      pinned: false,
      documentCount: 0,
        folderCount: 0,
    },
  ];

  it("includes current folder marked selected for files", () => {
    const file = {
      id: "doc-1",
      type: "file" as const,
      name: "Brief.pdf",
      kind: "pdf" as const,
      bytes: 1,
      folderId: "root-child",
      folderIds: ["root-child"],
      content: "",
      description: "",
      owner: "-",
      visibility: "Org-wide",
      uploadedBy: "-",
      createdAt: "",
      addedAt: "",
      updatedAt: "",
      hasStoredOriginal: true,
      hasPreviewPdf: false,
      pageCount: null,
      permissions: { canEdit: true, canDelete: true, canMove: true, canShare: true },
      pinned: false,
    };
    expect(buildFolderMoveOptions(folders, file)).toEqual([
      { id: "root-child", label: "Legal", selected: true },
      { id: "nested", label: "Legal / Deals", selected: false },
    ]);
  });

  it("excludes self, descendants, the current parent, and dataroom root when moving folders", () => {
    expect(buildFolderMoveOptions(folders, folders[0]).map((option) => option.id)).not.toContain(
      "root-child",
    );
    expect(buildFolderMoveOptions(folders, folders[1]).map((option) => option.id)).not.toContain(
      "org-root",
    );
    expect(buildFolderMoveOptions(folders, folders[1])).toEqual([]);
  });
});

describe("ragIngestionAffectingChange", () => {
  it("detects chunking and embedding changes only", () => {
    const changed = { ...sampleRagSettings, target_tokens: 256 };
    expect(ragIngestionAffectingChange(sampleRagSettings, changed)).toBe(true);
    expect(
      ragIngestionAffectingChange(sampleRagSettings, {
        ...sampleRagSettings,
        embedding_provider: "voyage",
      }),
    ).toBe(false);
  });
});

describe("date helpers", () => {
  it("dashes missing dates and sorts missing timestamps last", () => {
    expect(formatDataroomDate("2026-06-12T08:00:00Z", "UTC")).toBe("Jun 12, 2026");
    expect(formatDataroomDate("2026-06-12T20:00:00Z", "Asia/Taipei")).toBe("Jun 13, 2026");
    expect(formatDataroomDate("", "UTC")).toBe("-");
    expect(formatDataroomDate("not-a-date", "UTC")).toBe("-");
    expect(dataroomTimestamp("2026-06-12T08:00:00Z")).toBeGreaterThan(0);
    expect(dataroomTimestamp("")).toBe(0);
  });
});

describe("fileKindFromName", () => {
  it("maps known extensions and defaults the rest to pdf", () => {
    expect(fileKindFromName("Notes.MD")).toBe("md");
    expect(fileKindFromName("report.docx")).toBe("docx");
    expect(fileKindFromName("diagram.png")).toBe("image");
    expect(fileKindFromName("worker.py")).toBe("code");
    expect(fileKindFromName("mystery.xyz")).toBe("pdf");
  });
});

describe("documentPreviewMode", () => {
  it("routes binaries to stored originals and text to markdown", () => {
    expect(documentPreviewMode("report.pdf", "pdf")).toBe("pdf");
    expect(documentPreviewMode("scan.pdf")).toBe("pdf");
    expect(documentPreviewMode("photo.png", "png")).toBe("image");
    expect(documentPreviewMode("photo.jpg")).toBe("image");
    expect(documentPreviewMode("report.docx", "docx")).toBe("markdown");
    expect(documentPreviewMode("report.docx", "docx", true)).toBe("pdf");
    expect(documentPreviewMode("notes.md", "markdown")).toBe("markdown");
    expect(documentPreviewMode("readme.txt", "text")).toBe("markdown");
  });
});

describe("lockedExtension", () => {
  it("locks the extension only when it matches the stored format", () => {
    expect(lockedExtension("Q3 Board Report.pdf", "pdf")).toBe(".pdf");
    expect(lockedExtension("Plan.DOCX", "docx")).toBe(".DOCX");
    expect(lockedExtension("notes.txt", "text")).toBe(".txt");
    expect(lockedExtension("readme.md", "markdown")).toBe(".md");
    expect(lockedExtension("Release v1.2 notes", "markdown")).toBe("");
    expect(lockedExtension("Q3 Board Report", "pdf")).toBe("");
    expect(lockedExtension("pasted note", null)).toBe("");
  });
});

describe("documentDownloadUrl", () => {
  it("returns the proxy path only for stored pdf/image originals or Word PDF previews", () => {
    expect(documentDownloadUrl("doc-1", "report.pdf", "pdf", true)).toBe("/api/document-file/doc-1");
    expect(documentDownloadUrl("doc-2", "photo.png", "png", true)).toBe("/api/document-file/doc-2");
    expect(documentDownloadUrl("doc-3", "report.pdf", "pdf", false)).toBeNull();
    expect(documentDownloadUrl("doc-4", "notes.md", "markdown", true)).toBeNull();
    expect(documentDownloadUrl("doc-5", "report.docx", "docx", true)).toBeNull();
    expect(documentDownloadUrl("doc-6", "report.docx", "docx", true, true)).toBe(
      "/api/document-file/doc-6",
    );
    expect(documentDownloadUrl("doc-7", "report.docx", "docx", false, true)).toBe(
      "/api/document-file/doc-7",
    );
  });
});

const ALL_PERMISSIONS: DataroomPermissions = {
  canEdit: true,
  canDelete: true,
  canMove: true,
  canShare: true,
};

function makeFolder(
  overrides: Partial<DataroomFolder> & { id: string; parentId: string | null; name: string },
): DataroomFolder {
  return {
    type: "folder",
    folderKind: "user",
    systemRole: null,
    description: "",
    owner: "-",
    visibility: "Org-wide",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    permissions: ALL_PERMISSIONS,
    pinned: false,
    documentCount: 0,
    folderCount: 0,
    ...overrides,
  };
}

function makeFile(overrides: Partial<DataroomFile> & { id: string }): DataroomFile {
  const folderId = overrides.folderId ?? "legal";
  return {
    type: "file",
    name: `${overrides.id}.pdf`,
    kind: "pdf",
    bytes: 1,
    folderId,
    folderIds: [folderId],
    content: "",
    description: "",
    owner: "-",
    visibility: "Org-wide",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    hasStoredOriginal: true,
    hasPreviewPdf: false,
    pageCount: null,
    permissions: ALL_PERMISSIONS,
    pinned: false,
    ...overrides,
  };
}

const bulkFolders = [
  makeFolder({ id: "legal", parentId: "org-root", name: "Legal" }),
  makeFolder({ id: "deals", parentId: "legal", name: "Deals" }),
  makeFolder({ id: "research", parentId: "org-root", name: "Research" }),
];

describe("bulkSelectionEligibility", () => {
  it("enables every action when all items carry the permission", () => {
    const selection = [
      makeFile({ id: "a", folderId: "legal" }),
      makeFile({ id: "b", folderId: "legal" }),
    ];
    const eligibility = bulkSelectionEligibility(selection);
    expect(eligibility.move.enabled).toBe(true);
    expect(eligibility.share.enabled).toBe(true);
    expect(eligibility.delete.enabled).toBe(true);
  });

  it.each([
    [1, "1 item is read-only for you"],
    [2, "2 items are read-only for you"],
  ])("disables delete/move when %i item(s) lack the permission, and says so", (n, reason) => {
    const readOnly = { canEdit: false, canDelete: false, canMove: false, canShare: false };
    const selection = [
      makeFile({ id: "ok", folderId: "legal" }),
      ...Array.from({ length: n }, (_, i) => makeFile({ id: `ro${i}`, folderId: "legal", permissions: readOnly })),
    ];
    const eligibility = bulkSelectionEligibility(selection);
    expect(eligibility.delete).toEqual({ enabled: false, reason });
    expect(eligibility.move.enabled).toBe(false);
  });

  it("allows sharing files only", () => {
    const selection = [makeFile({ id: "a", folderId: "legal" }), bulkFolders[0]];
    expect(bulkSelectionEligibility(selection).share).toEqual({
      enabled: false,
      reason: "Only files can be shared",
    });
    expect(bulkSelectionEligibility(selection).move.enabled).toBe(true);
  });

  it("keeps connections out of every bulk action", () => {
    const connector = {
      id: "conn-1",
      type: "connector" as const,
      provider: "google-drive" as const,
      name: "Google Drive",
      status: "connected" as const,
      account: "ops@example.com",
      lastSyncedAt: "",
      description: "",
      owner: "-",
      visibility: "Org-wide",
      uploadedBy: "-",
      createdAt: "",
      addedAt: "",
      updatedAt: "",
      permissions: { canEdit: false, canDelete: true, canMove: false, canShare: false },
      pinned: false,
    };
    const eligibility = bulkSelectionEligibility([makeFile({ id: "a" }), connector]);
    expect(eligibility.move).toEqual({ enabled: false, reason: "Connections can't be moved" });
    expect(eligibility.delete).toEqual({
      enabled: false,
      reason: "Disconnect connections one at a time",
    });
  });

  it("disables everything for an empty selection without inventing a reason", () => {
    const eligibility = bulkSelectionEligibility([]);
    expect(eligibility.move).toEqual({ enabled: false, reason: null });
    expect(eligibility.delete).toEqual({ enabled: false, reason: null });
  });
});

describe("buildBulkFolderMoveOptions", () => {
  it("excludes every selected folder and its descendants", () => {
    const selection = [bulkFolders[0], makeFile({ id: "a", folderId: "research" })];
    expect(buildBulkFolderMoveOptions(bulkFolders, selection).map((o) => o.id)).toEqual([
      "research",
    ]);
  });

  it("excludes a destination that would move nothing", () => {
    const selection = [
      makeFile({ id: "a", folderId: "legal" }),
      makeFile({ id: "b", folderId: "legal" }),
    ];
    expect(buildBulkFolderMoveOptions(bulkFolders, selection).map((o) => o.id)).not.toContain(
      "legal",
    );
  });

  it("keeps a destination that only some of the selection already sits in", () => {
    const selection = [
      makeFile({ id: "a", folderId: "legal" }),
      makeFile({ id: "b", folderId: "research" }),
    ];
    expect(buildBulkFolderMoveOptions(bulkFolders, selection).map((o) => o.id)).toContain("legal");
  });
});

describe("buildBulkFolderShareOptions", () => {
  it("marks a folder selected only when every file already links it", () => {
    const files = [
      makeFile({ id: "a", folderId: "legal", folderIds: ["legal", "research"] }),
      makeFile({ id: "b", folderId: "legal", folderIds: ["legal"] }),
    ];
    const options = buildBulkFolderShareOptions(bulkFolders, files);
    expect(options.find((o) => o.id === "legal")?.selected).toBe(true);
    expect(options.find((o) => o.id === "research")?.selected).toBe(false);
  });
});

describe("describeResourceSelection", () => {
  const en = i18n.getFixedT("en");
  it("names the kinds it holds", () => {
    expect(describeResourceSelection([makeFile({ id: "a" })], en, "en")).toBe("1 file");
    expect(describeResourceSelection([makeFile({ id: "a" }), makeFile({ id: "b" })], en, "en")).toBe("2 files");
    expect(describeResourceSelection([makeFile({ id: "a" }), bulkFolders[0]], en, "en")).toBe("1 file and 1 folder");
  });

  it("speaks the reader's language, joining the kinds the way that language does", async () => {
    i18n.addResourceBundle("zh-TW", "common", zhCommon, true, true);
    const zh = i18n.getFixedT("zh-TW");
    expect(describeResourceSelection([makeFile({ id: "a" }), makeFile({ id: "b" })], zh, "zh-TW")).toBe("2 個檔案");
    expect(describeResourceSelection([makeFile({ id: "a" }), bulkFolders[0]], zh, "zh-TW")).toBe("1 個檔案和1 個資料夾");
  });
});

describe("bulkResultMessage", () => {
  it.each<[Parameters<typeof bulkResultMessage>, string]>([
    [["move", 4, 0, "Research"], "Moved 4 items to Research"],
    [["delete", 3, 0], "Deleted 3 items"],
    [["move", 3, 1, "Research"], "Moved 3 of 4 items to Research, 1 failed"],
    [["share", 1, 2, "Legal"], "Shared 1 of 3 items to Legal, 2 failed"],
  ])("%j → %s", (args, expected) => {
    expect(bulkResultMessage(...args)).toBe(expected);
  });
});

describe("pruneNestedSelection", () => {
  it.each([
    ["a file inside a selected folder", [bulkFolders[0], makeFile({ id: "inside", folderId: "legal" }), makeFile({ id: "outside", folderId: "research" })], ["legal", "outside"]],
    ["a subfolder of a selected folder", [bulkFolders[0], bulkFolders[1]], ["legal"]],
    ["nothing when no folders are selected", [makeFile({ id: "a" }), makeFile({ id: "b" })], ["a", "b"]],
  ])("drops %s", (_label, selection, expected) => {
    expect(pruneNestedSelection(bulkFolders, selection).map((r) => r.id)).toEqual(expected);
  });
});

describe("bulkBlockedReasons", () => {
  it("says nothing when the whole selection is actionable", () => {
    expect(bulkBlockedReasons([makeFile({ id: "a" }), makeFile({ id: "b" })])).toEqual([]);
  });

  it("collapses a permission blocker to one line", () => {
    const readOnly = { canEdit: false, canDelete: false, canMove: false, canShare: false };
    expect(
      bulkBlockedReasons([makeFile({ id: "a" }), makeFile({ id: "b", permissions: readOnly })]),
    ).toEqual(["1 item is read-only for you"]);
  });

  it("keeps the share-only blocker when folders are in the mix", () => {
    expect(bulkBlockedReasons([makeFile({ id: "a" }), bulkFolders[0]])).toEqual([
      "Only files can be shared",
    ]);
  });
});

describe("mergeFetchedFiles", () => {
  const folders = [makeFolder({ id: "mine", parentId: "org-root", name: "Mine", visibility: "Personal" })];

  it("adds each fetched file once, after the page's own", () => {
    const page = [makeFile({ id: "a", folderId: "mine" })];
    const fetched = [makeFile({ id: "a", folderId: "mine" }), makeFile({ id: "b", folderId: "mine" })];
    expect(mergeFetchedFiles(page, fetched, folders, new Set()).map((file) => file.id)).toEqual(["a", "b"]);
  });

  it("gives a fetched file its folder's visibility and its pin", () => {
    const [, added] = mergeFetchedFiles([], [makeFile({ id: "x" }), makeFile({ id: "b", folderId: "mine" })], folders, new Set(["b"]));
    expect(added).toMatchObject({ id: "b", visibility: "Personal", pinned: true });
  });

  it("returns the page's own array when nothing new was fetched", () => {
    const page = [makeFile({ id: "a" })];
    expect(mergeFetchedFiles(page, [makeFile({ id: "a" })], folders, new Set())).toBe(page);
  });
});
