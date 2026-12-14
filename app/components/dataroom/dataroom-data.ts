/**
 * Dataroom domain model shared by the page, cards, and side panels.
 *
 * Instances are produced server-side in `~/lib/dataroom.server.ts` from the
 * FastAPI folder/document/connector APIs; this module holds only types and
 * pure helpers. No network calls.
 */
import type { TFunction } from "i18next";
import { formatEditedDate } from "~/utils/format";
import type { LiteLLMModelOption } from "~/utils/models";

/* ------------------------------------------------------------------ */
/* Resources                                                           */
/* ------------------------------------------------------------------ */

export type DataroomPermissions = {
  canEdit: boolean;
  canDelete: boolean;
  canMove: boolean;
  canShare: boolean;
};

export const READ_ONLY_PERMISSIONS: DataroomPermissions = {
  canEdit: false,
  canDelete: false,
  canMove: false,
  canShare: false,
};

/** Orphaned system folders (backing team/user gone) — delete when caller has write access. */
export const ORPHAN_SYSTEM_PERMISSIONS: DataroomPermissions = {
  canEdit: false,
  canDelete: true,
  canMove: false,
  canShare: false,
};

export const FULL_PERMISSIONS: DataroomPermissions = {
  canEdit: true,
  canDelete: true,
  canMove: true,
  canShare: true,
};

export type DataroomFileKind = "pdf" | "docx" | "md" | "json" | "image" | "code" | "spreadsheet";

type ResourceBase = {
  id: string;
  name: string;
  description: string;
  owner: string;
  /** Audience label, e.g. "Org-wide" / "Team only". */
  visibility: string;
  uploadedBy: string;
  /** ISO timestamps; empty string when the API has no value (renders as "—"). */
  createdAt: string;
  /** When the resource was added to this dataroom. */
  addedAt: string;
  updatedAt: string;
  permissions: DataroomPermissions;
  pinned: boolean;
};

export type DataroomFile = ResourceBase & {
  type: "file";
  kind: DataroomFileKind;
  bytes: number;
  /** Primary folder link (first of folderIds); null for unfiled documents. */
  folderId: string | null;
  /** Every folder this document is linked into. */
  folderIds: string[];
  /** Backend `source_format` (pdf, docx, markdown, …) for preview routing. */
  sourceFormat?: string | null;
  /** True when MinIO holds the original upload bytes (`storage_key` server-side). */
  hasStoredOriginal: boolean;
  /** True when the backend generated a LibreOffice PDF preview for Word uploads. */
  hasPreviewPdf: boolean;
  importSourceUrl?: string | null;
  /** Markdown body rendered in thumbnails and the full preview. Empty in list
   * responses; populated only for the previewed document. */
  content: string;
  /** Number of pages in the original document (PDF page count, etc.). */
  pageCount: number | null;
  /** Ingestion state; absent means chunked, embedded, and ready for retrieval. */
  processing?: "in_progress" | "failed";
};

export type PreviewFile = Pick<DataroomFile, "id" | "name" | "content">;

export type FolderSystemRole =
  | "org_root"
  | "team_root"
  | "user_personal_org"
  | "user_personal_team"
  | null;

export type DataroomFolder = ResourceBase & {
  type: "folder";
  /** Parent folder id; direct children of the org root use the org root id. */
  parentId: string | null;
  folderKind: "system" | "user";
  systemRole: FolderSystemRole;
  /** True when the backing team/user no longer exists (org admin may delete). */
  entityMissing?: boolean;
  /** Authoritative file count from the folder tree (not affected by pagination). */
  documentCount: number;
  /** Direct subfolder count from the folder tree. */
  folderCount: number;
};

export function organizationLevelFolders(
  folders: DataroomFolder[],
  rootFolderId: string,
): DataroomFolder[] {
  return folders.filter(
    (folder) => folder.id === rootFolderId || folder.systemRole === "org_root",
  );
}

export function teamLevelFolders(
  folders: DataroomFolder[],
  rootFolderId: string,
): DataroomFolder[] {
  return folders.filter(
    (folder) =>
      folder.parentId === rootFolderId && folder.systemRole === "team_root",
  );
}

export function personalLevelFolders(
  folders: DataroomFolder[],
  rootFolderId: string,
): DataroomFolder[] {
  return folders.filter(
    (folder) =>
      folder.parentId === rootFolderId && folder.systemRole === "user_personal_org",
  );
}

export function connectedConnectors(connectors: DataroomConnector[]): DataroomConnector[] {
  return connectors.filter((connector) => connector.status === "connected");
}

export function isSystemFolder(folder: DataroomFolder): boolean {
  return folder.folderKind === "system";
}

export function userFolders(folders: DataroomFolder[]): DataroomFolder[] {
  return folders.filter((folder) => folder.folderKind === "user");
}

/** Current user's org-level personal system folder (when visible in the tree). */
export function personalOrgFolder(folders: DataroomFolder[]): DataroomFolder | null {
  return (
    folders.find((folder) => folder.systemRole === "user_personal_org") ?? null
  );
}

export function childUserFolders(
  folders: DataroomFolder[],
  parentId: string,
): DataroomFolder[] {
  return folders.filter(
    (folder) => folder.parentId === parentId && folder.folderKind === "user",
  );
}

/** Org root folder id from a flattened tree. */
export function dataroomOrgRootId(folders: DataroomFolder[]): string | null {
  return folders.find((folder) => folder.systemRole === "org_root")?.id ?? null;
}

function isOrgRootFolder(folder: DataroomFolder, rootFolderId: string): boolean {
  return folder.id === rootFolderId || folder.systemRole === "org_root";
}

/**
 * UI parent for breadcrumbs/navigation. Org-root children that appear at the
 * dataroom root (team + org personal) skip the org root in the trail.
 */
export function uiParentFolderId(
  folder: DataroomFolder,
  folders: DataroomFolder[],
  rootFolderId: string,
): string | null {
  const parentId = folder.parentId;
  if (!parentId) return null;
  const parent = folders.find((candidate) => candidate.id === parentId);
  if (!parent) return null;
  if (
    isOrgRootFolder(parent, rootFolderId) &&
    (folder.systemRole === "user_personal_org" || folder.systemRole === "team_root")
  ) {
    return null;
  }
  return parent.id;
}

/** Breadcrumb trail matching dataroom navigation (not raw DB parent chain). */
export function buildUiFolderTrail(
  folders: DataroomFolder[],
  folder: DataroomFolder,
  rootFolderId: string,
): DataroomFolder[] {
  const trail: DataroomFolder[] = [];
  let cursor: DataroomFolder | null = folder;
  while (cursor) {
    trail.unshift(cursor);
    const parentId = uiParentFolderId(cursor, folders, rootFolderId);
    cursor = parentId ? (folders.find((candidate) => candidate.id === parentId) ?? null) : null;
  }
  return trail;
}

/** Personal system folders scoped to a team root. */
export function teamPersonalFolders(
  folders: DataroomFolder[],
  teamFolderId: string,
): DataroomFolder[] {
  return folders.filter(
    (folder) =>
      folder.parentId === teamFolderId && folder.systemRole === "user_personal_team",
  );
}

export function isTeamRootFolder(folder: DataroomFolder): boolean {
  return folder.systemRole === "team_root";
}

export type ConnectorProviderId =
  | "google-drive"
  | "sharepoint"
  | "onedrive"
  | "dropbox"
  | "s3"
  | "custom";

export type DataroomConnector = ResourceBase & {
  type: "connector";
  provider: ConnectorProviderId;
  account: string;
  /** Only "connected" sources appear in the main grid; the rest live in the panel. */
  status: "connected" | "needs-auth" | "pending";
  lastSyncedAt: string;
};

export type DataroomResource = DataroomFile | DataroomFolder | DataroomConnector;

/** Max folder/file cards shown before the section expand control. */
export const DATAROOM_GRID_PREVIEW_LIMIT = 5;

export function previewSectionItems<T>(
  items: T[],
  limit = DATAROOM_GRID_PREVIEW_LIMIT,
): { visible: T[]; hasMore: boolean; total: number } {
  const total = items.length;
  if (total <= limit) {
    return { visible: items, hasMore: false, total };
  }
  return { visible: items.slice(0, limit), hasMore: true, total };
}

/**
 * The page's files plus ones fetched after it loaded (later pages, one folder's own), each once.
 * Fetched files get the pin and folder visibility the page loader would have given them.
 */
export function mergeFetchedFiles(
  files: DataroomFile[],
  fetched: DataroomFile[],
  folders: DataroomFolder[],
  pinnedIds: ReadonlySet<string>,
): DataroomFile[] {
  const seen = new Set(files.map((file) => file.id));
  const visibilityByFolderId = new Map(folders.map((folder) => [folder.id, folder.visibility]));
  const added: DataroomFile[] = [];
  for (const file of fetched) {
    if (seen.has(file.id)) continue;
    seen.add(file.id);
    added.push({
      ...file,
      pinned: pinnedIds.has(file.id),
      visibility: (file.folderId && visibilityByFolderId.get(file.folderId)) || file.visibility,
    });
  }
  return added.length > 0 ? [...files, ...added] : files;
}

/** Flat folder list with breadcrumb-style labels for import/upload pickers. */
export function buildFolderImportOptions(
  folders: DataroomFolder[],
): { id: string; label: string }[] {
  const rootFolderId = dataroomOrgRootId(folders);
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  const labelFor = (folder: DataroomFolder): string => {
    if (rootFolderId) {
      return buildUiFolderTrail(folders, folder, rootFolderId)
        .map((segment) => segment.name)
        .join(" / ");
    }
    const parts = [folder.name];
    let cursor = folder.parentId ? (byId.get(folder.parentId) ?? null) : null;
    while (cursor) {
      parts.unshift(cursor.name);
      cursor = cursor.parentId ? (byId.get(cursor.parentId) ?? null) : null;
    }
    return parts.join(" / ");
  };
  return folders
    .map((folder) => ({ id: folder.id, label: labelFor(folder) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function descendantFolderIds(folders: DataroomFolder[], folderId: string): Set<string> {
  const blocked = new Set<string>();
  const walk = (parentId: string) => {
    for (const folder of folders) {
      if (folder.parentId === parentId) {
        blocked.add(folder.id);
        walk(folder.id);
      }
    }
  };
  walk(folderId);
  return blocked;
}

/** Destination folders for Move to…, excluding invalid/no-op targets. */
export function buildFolderMoveOptions(
  folders: DataroomFolder[],
  resource: DataroomFile | DataroomFolder,
): { id: string; label: string; selected?: boolean }[] {
  const options = buildFolderImportOptions(folders);

  if (resource.type === "file") {
    const currentId = resource.folderId;
    return options.map((option) => ({
      ...option,
      selected: option.id === currentId,
    }));
  }

  const blocked = descendantFolderIds(folders, resource.id);
  blocked.add(resource.id);

  return options
    .filter((option) => !blocked.has(option.id) && option.id !== resource.parentId)
    .map((option) => ({ ...option, selected: resource.parentId === option.id }));
}

/* ------------------------------------------------------------------ */
/* Bulk selection                                                      */
/* ------------------------------------------------------------------ */

export type BulkAction = "move" | "share" | "delete";

/** Whether one bulk action is available for the current selection, and the
 *  reason when it is not. */
export type BulkEligibility = { enabled: boolean; reason: string | null };

const BULK_CONNECTOR_REASON: Record<BulkAction, string> = {
  move: "Connections can't be moved",
  share: "Connections can't be shared",
  delete: "Disconnect connections one at a time",
};

function readOnlyReason(count: number): string {
  return count === 1 ? "1 item is read-only for you" : `${count} items are read-only for you`;
}

/**
 * Gates the tray's bulk actions on the INTERSECTION of the selection: one item
 * that cannot be moved disables Move for the whole selection, with a reason,
 * rather than quietly acting on the subset that can. Connections are never
 * part of a bulk action - disconnecting is a different, per-connection act.
 */
export function bulkSelectionEligibility(
  resources: DataroomResource[],
): Record<BulkAction, BulkEligibility> {
  if (resources.length === 0) {
    const empty: BulkEligibility = { enabled: false, reason: null };
    return { move: empty, share: empty, delete: empty };
  }
  const hasConnector = resources.some((resource) => resource.type === "connector");
  const hasFolder = resources.some((resource) => resource.type === "folder");
  const blocked = (action: BulkAction, permitted: (r: DataroomResource) => boolean) => {
    if (hasConnector) return { enabled: false, reason: BULK_CONNECTOR_REASON[action] };
    const denied = resources.filter((resource) => !permitted(resource)).length;
    if (denied > 0) return { enabled: false, reason: readOnlyReason(denied) };
    return { enabled: true, reason: null };
  };
  return {
    move: blocked("move", (resource) => resource.permissions.canMove),
    share: hasFolder && !hasConnector
      ? { enabled: false, reason: "Only files can be shared" }
      : blocked("share", (resource) => resource.permissions.canShare),
    delete: blocked("delete", (resource) => resource.permissions.canDelete),
  };
}

/**
 * The distinct reasons to show above a bulk menu. Disabled menu items swallow
 * their tooltip in Chrome, so a blocked action has to say why in the panel
 * itself. Connections collapse to one line instead of three near-identical
 * ones.
 */
export function bulkBlockedReasons(resources: DataroomResource[]): string[] {
  if (resources.some((resource) => resource.type === "connector")) {
    return ["Connections aren't part of bulk actions"];
  }
  const eligibility = bulkSelectionEligibility(resources);
  const reasons = [eligibility.move.reason, eligibility.share.reason, eligibility.delete.reason];
  return [...new Set(reasons.filter((reason): reason is string => reason != null))];
}

/** Where a resource sits today: a file's primary folder, a folder's parent. */
function currentLocationId(resource: DataroomFile | DataroomFolder): string | null {
  return resource.type === "file" ? resource.folderId : resource.parentId;
}

/**
 * Destinations for moving a whole selection. Drops every selected folder and
 * its descendants (a folder cannot move inside itself) and any destination the
 * entire selection already sits in, which would move nothing.
 */
export function buildBulkFolderMoveOptions(
  folders: DataroomFolder[],
  resources: DataroomResource[],
): { id: string; label: string }[] {
  const movable = resources.filter(
    (resource): resource is DataroomFile | DataroomFolder => resource.type !== "connector",
  );
  if (movable.length === 0) return [];
  const blocked = new Set<string>();
  for (const resource of movable) {
    if (resource.type !== "folder") continue;
    blocked.add(resource.id);
    for (const id of descendantFolderIds(folders, resource.id)) blocked.add(id);
  }
  const locations = new Set(
    movable.map(currentLocationId).filter((id): id is string => id != null),
  );
  const sharedLocation = locations.size === 1 ? [...locations][0] : null;
  return buildFolderImportOptions(folders).filter(
    (option) => !blocked.has(option.id) && option.id !== sharedLocation,
  );
}

/**
 * Destinations for sharing files into a folder. Sharing adds a link rather
 * than moving, so every folder stays on offer; one already linked by EVERY
 * selected file is marked selected.
 */
export function buildBulkFolderShareOptions(
  folders: DataroomFolder[],
  files: DataroomFile[],
): { id: string; label: string; selected: boolean }[] {
  return buildFolderImportOptions(folders).map((option) => ({
    ...option,
    selected: files.length > 0 && files.every((file) => file.folderIds.includes(option.id)),
  }));
}

/**
 * Drops items that ride along with a selected ancestor folder: moving or
 * deleting a folder already carries everything inside it, so submitting the
 * children too would either pull a file OUT of the folder it is moving with,
 * or 404 against rows the cascade already removed.
 */
export function pruneNestedSelection(
  folders: DataroomFolder[],
  resources: DataroomResource[],
): DataroomResource[] {
  const selectedFolderIds = resources
    .filter((resource): resource is DataroomFolder => resource.type === "folder")
    .map((folder) => folder.id);
  if (selectedFolderIds.length === 0) return resources;
  const covered = new Set<string>();
  for (const folderId of selectedFolderIds) {
    for (const id of descendantFolderIds(folders, folderId)) covered.add(id);
  }
  return resources.filter((resource) => {
    if (resource.type === "connector") return true;
    if (resource.type === "folder") return !covered.has(resource.id);
    const parent = resource.folderId;
    return parent == null || !(covered.has(parent) || selectedFolderIds.includes(parent));
  });
}

/** Plain-language selection summary for confirmations ("2 files and 1 folder"), in the reader's language. */
export function describeResourceSelection(resources: DataroomResource[], t: TFunction, language: string): string {
  const counts = { file: 0, folder: 0, connector: 0 };
  for (const resource of resources) counts[resource.type] += 1;
  const parts = [
    counts.file > 0 ? t("dataroom.selection.file", { count: counts.file, defaultValue: "{{count}} files" }) : null,
    counts.folder > 0 ? t("dataroom.selection.folder", { count: counts.folder, defaultValue: "{{count}} folders" }) : null,
    counts.connector > 0
      ? t("dataroom.selection.connection", { count: counts.connector, defaultValue: "{{count}} connections" })
      : null,
  ].filter((part): part is string => part != null);
  if (parts.length === 0) return t("dataroom.selection.nothing", "nothing");
  return new Intl.ListFormat(language, { type: "conjunction" }).format(parts);
}

const BULK_VERB: Record<BulkAction, string> = {
  move: "Moved",
  share: "Shared",
  delete: "Deleted",
};

/** One toast for a whole bulk run, honest about partial failure. */
export function bulkResultMessage(
  action: BulkAction,
  succeeded: number,
  failed: number,
  targetLabel?: string,
): string {
  const total = succeeded + failed;
  const destination = action === "delete" || !targetLabel ? "" : ` to ${targetLabel}`;
  const noun = total === 1 ? "item" : "items";
  if (failed === 0) return `${BULK_VERB[action]} ${succeeded} ${noun}${destination}`;
  return `${BULK_VERB[action]} ${succeeded} of ${total} ${noun}${destination}, ${failed} failed`;
}

/* ------------------------------------------------------------------ */
/* RAG settings                                                        */
/* ------------------------------------------------------------------ */

export type RagSettings = {
  chunking_method: "token" | "semantic";
  target_tokens: number;
  overlap_tokens: number;
  embedding_provider: string;
  embedding_model: string;
};

export type RagConfig = {
  settings: RagSettings;
};

/** True when a RAG save requires re-chunking and/or re-embedding. */
export function ragIngestionAffectingChange(before: RagSettings, after: RagSettings): boolean {
  return (
    before.chunking_method !== after.chunking_method ||
    before.target_tokens !== after.target_tokens ||
    before.overlap_tokens !== after.overlap_tokens ||
    before.embedding_model !== after.embedding_model
  );
}

export const RAG_EMBEDDING_PROVIDERS = [
  { id: "openai", label: "OpenAI", models: ["text-embedding-3-small", "text-embedding-3-large"] },
  { id: "voyage", label: "Voyage AI", models: ["voyage-3-lite", "voyage-3"] },
  { id: "cohere", label: "Cohere", models: ["embed-multilingual-v3", "embed-v4.0"] },
] as const;

function embeddingModelMatchesCatalog(modelId: string, catalogId: string): boolean {
  return modelId === catalogId || modelId.endsWith(`/${catalogId}`) || catalogId.endsWith(`/${modelId}`);
}

/** Map a saved embedding model id onto a LiteLLM catalog entry, if present. */
export function findEmbeddingCatalogModel(
  modelId: string,
  models: LiteLLMModelOption[],
): LiteLLMModelOption | undefined {
  return models.find((m) => embeddingModelMatchesCatalog(modelId, m.id));
}

/** Align saved embedding fields with the key-gated catalog (provider label + model id). */
export function normalizeRagEmbeddingSettings(
  settings: RagSettings,
  models: LiteLLMModelOption[],
  baseSettings: RagSettings,
): RagSettings {
  if (models.length === 0) return settings;
  const match = findEmbeddingCatalogModel(settings.embedding_model, models);
  if (match) {
    return { ...settings, embedding_provider: match.provider, embedding_model: match.id };
  }
  const providerLabel = RAG_EMBEDDING_PROVIDERS.find((p) => p.id === baseSettings.embedding_provider)?.label;
  const providerPool = providerLabel ? models.filter((m) => m.provider === providerLabel) : [];
  const pool = providerPool.length > 0 ? providerPool : models;
  const pick = pool[pool.length - 1];
  return { ...settings, embedding_provider: pick.provider, embedding_model: pick.id };
}

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

export function formatDataroomBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDataroomDate(iso: string, timeZone: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "-";
  return formatEditedDate(ts, timeZone);
}

/** Millisecond timestamp for sorting; 0 when the value is missing/invalid. */
export function dataroomTimestamp(iso: string): number {
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : 0;
}

const KIND_BY_EXTENSION: Record<string, DataroomFileKind> = {
  pdf: "pdf",
  doc: "docx",
  docx: "docx",
  md: "md",
  markdown: "md",
  txt: "md",
  json: "json",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  svg: "image",
  xlsx: "spreadsheet",
  xls: "spreadsheet",
  csv: "spreadsheet",
  py: "code",
  ts: "code",
  tsx: "code",
  js: "code",
  jsx: "code",
  go: "code",
  java: "code",
  rb: "code",
  rs: "code",
};

export function fileKindFromName(name: string): DataroomFileKind {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return KIND_BY_EXTENSION[ext] ?? "pdf";
}

/** How the dataroom should render a document preview (markdown body vs stored original). */
export type DataroomPreviewMode = "markdown" | "pdf" | "image";

const IMAGE_SOURCE_FORMATS = new Set(["png", "jpg", "jpeg", "gif", "webp", "svg", "image"]);
const PDF_SOURCE_FORMATS = new Set(["pdf"]);
const OFFICE_SOURCE_FORMATS = new Set(["doc", "docx"]);
const SPREADSHEET_SOURCE_FORMATS = new Set(["xlsx", "xls", "csv"]);

/** Prefer the stored original in MinIO for binaries; markdown/text stay on `content`. */
export function documentPreviewMode(
  name: string,
  sourceFormat?: string | null,
  hasPreviewPdf = false,
): DataroomPreviewMode {
  const kind = fileKindFromName(name);
  if (kind === "image") return "image";
  const fmt = (sourceFormat ?? "").toLowerCase().replace(/^\./, "");
  if (IMAGE_SOURCE_FORMATS.has(fmt)) return "image";
  if (kind === "pdf" || PDF_SOURCE_FORMATS.has(fmt)) return "pdf";
  if (hasPreviewPdf && (kind === "docx" || OFFICE_SOURCE_FORMATS.has(fmt))) return "pdf";
  return "markdown";
}

const TEXT_FORMAT_EXTENSIONS: Record<string, string> = { text: ".txt", markdown: ".md" };

export function lockedExtension(name: string, sourceFormat?: string | null): string {
  if (!sourceFormat) return "";
  const ext = TEXT_FORMAT_EXTENSIONS[sourceFormat] ?? `.${sourceFormat}`;
  return name.toLowerCase().endsWith(ext.toLowerCase()) ? name.slice(name.length - ext.length) : "";
}

/** Same-origin proxy path for stored originals (PDF/images); safe for iframe/img under CSP. */
export function documentFilePreviewPath(documentId: string): string {
  return `/api/document-file/${encodeURIComponent(documentId)}`;
}

/** Gated same-origin preview URL: stored PDF/image originals or Word PDF previews. */
export function documentDownloadUrl(
  documentId: string,
  name: string,
  sourceFormat: string | null | undefined,
  hasStoredOriginal: boolean,
  hasPreviewPdf = false,
): string | null {
  const previewMode = documentPreviewMode(name, sourceFormat, hasPreviewPdf);
  if (previewMode === "image") {
    return hasStoredOriginal ? documentFilePreviewPath(documentId) : null;
  }
  if (previewMode === "pdf") {
    return hasStoredOriginal || hasPreviewPdf ? documentFilePreviewPath(documentId) : null;
  }
  const fmt = (sourceFormat ?? "").toLowerCase().replace(/^\./, "");
  if (SPREADSHEET_SOURCE_FORMATS.has(fmt) && hasStoredOriginal) {
    return documentFilePreviewPath(documentId);
  }
  return null;
}

export const FILE_KIND_LABEL: Record<DataroomFileKind, string> = {
  pdf: "PDF",
  docx: "Word",
  md: "Markdown",
  json: "JSON",
  image: "Image",
  code: "Code",
  spreadsheet: "Spreadsheet",
};

const CONNECTOR_PROVIDER_LABELS: Record<ConnectorProviderId, string> = {
  "google-drive": "Google Drive",
  sharepoint: "SharePoint",
  onedrive: "OneDrive",
  dropbox: "Dropbox",
  s3: "Amazon S3",
  custom: "Connector",
};

/** Providers implemented in the backend but not offered in the connect UI yet. */
export const HIDDEN_CONNECTOR_PROVIDERS = new Set<ConnectorProviderId>([
  "dropbox",
]);

/** Catalog shown in the connector panel; mirrors configured backend providers
 *  (Google Drive + Microsoft SharePoint/OneDrive + S3). SharePoint/OneDrive
 *  require CONNECTOR_MICROSOFT_CLIENT_ID/SECRET set on the server to connect. */
export const CONNECTOR_CATALOG: {
  provider: ConnectorProviderId;
  name: string;
  blurb: string;
}[] = [
  { provider: "google-drive", name: "Google Drive", blurb: "Shared drives and My Drive folders." },
  { provider: "sharepoint", name: "SharePoint", blurb: "Document libraries across your SharePoint sites." },
  { provider: "onedrive", name: "OneDrive", blurb: "Files and folders from OneDrive for Business." },
  { provider: "s3", name: "Amazon S3", blurb: "Buckets via access key or S3-compatible endpoint." },
];

export function connectorProviderLabel(provider: ConnectorProviderId): string {
  return CONNECTOR_PROVIDER_LABELS[provider] ?? "Connector";
}

/* ------------------------------------------------------------------ */
/* Connector directories                                               */
/* ------------------------------------------------------------------ */

export type ConnectorDirFile = {
  type: "file";
  /** Remote file reference (Drive/Graph item id, S3 key, Dropbox path…). */
  id: string;
  name: string;
  /** Remote path; used for Dropbox-style imports and breadcrumbs. */
  path: string;
  kind: DataroomFileKind;
  bytes: number;
  modifiedAt: string;
  /** Remote MIME type from browse; lets us block unimportable types before any request. */
  mimeType?: string;
};

/** Native Google types whose export the ingest pipeline can actually accept.
 * Sheets are excluded — they export to CSV, which we can't ingest yet — as are
 * Forms/folders/shortcuts/Sites, which have no usable export. Mirrors the server's
 * google_drive_is_importable. */
const GOOGLE_IMPORTABLE_NATIVE_TYPES = new Set([
  "application/vnd.google-apps.document",
  "application/vnd.google-apps.presentation",
]);

const GOOGLE_NATIVE_TYPE_LABELS: Record<string, string> = {
  "application/vnd.google-apps.spreadsheet": "Google Sheet",
  "application/vnd.google-apps.form": "Google Form",
  "application/vnd.google-apps.folder": "Folder",
  "application/vnd.google-apps.shortcut": "Shortcut",
  "application/vnd.google-apps.site": "Google Site",
  "application/vnd.google-apps.map": "Google My Map",
  "application/vnd.google-apps.jam": "Jamboard",
  "application/vnd.google-apps.drawing": "Google Drawing",
};

/** Whether a remote file can produce importable bytes. Unknown types pass through
 * so the server stays the source of truth; known non-exportable types are blocked. */
export function isImportableMimeType(mimeType: string | undefined): boolean {
  if (!mimeType || !mimeType.startsWith("application/vnd.google-apps.")) return true;
  return GOOGLE_IMPORTABLE_NATIVE_TYPES.has(mimeType);
}

export function googleNativeTypeLabel(mimeType: string | undefined): string {
  return (mimeType && GOOGLE_NATIVE_TYPE_LABELS[mimeType]) || "This file type";
}

export type ConnectorDirFolder = {
  type: "folder";
  id: string;
  name: string;
  /** Remote path passed to the browse endpoint when opening this folder. */
  path: string;
};

export type ConnectorDirEntry = ConnectorDirFolder | ConnectorDirFile;
