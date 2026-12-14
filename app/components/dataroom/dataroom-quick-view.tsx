/**
 * Quick view: right-side overlay (single click). Slides over the grid so card
 * sizes stay fixed - small thumbnail + metadata; RAG settings for files only.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ChevronDown,
  Eye,
  ExternalLink,
  Folder,
  FolderInput,
  Link2,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  FILE_KIND_LABEL,
  buildFolderMoveOptions,
  formatDataroomBytes,
  formatDataroomDate,
  lockedExtension,
  type DataroomFile,
  type DataroomFolder,
  type DataroomResource,
  type RagConfig,
} from "~/components/dataroom/dataroom-data";
import { useTimeZone } from "~/hooks/use-time-zone";
import {
  CONNECTOR_PROVIDER_ICON,
  FileKindBadge,
  FileThumb,
  InlineResourceName,
  type ResourceAction,
} from "~/components/dataroom/dataroom-cards";
import { DataroomRagSettings, type EmbeddingModelOption } from "~/components/dataroom/dataroom-rag-settings";
import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { useScrollFade } from "~/lib/use-scroll-fade";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

const PANEL_WIDTH = 360;
/** Matches `--duration-slow` - keep panel content mounted through the close animation. */
const PANEL_CLOSE_MS = 260;

function MetaTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2">
      <p className="text-caption font-semibold uppercase leading-4 text-[var(--text-muted)]">
        {label}
      </p>
      <Tooltip label={value}>
        <p className="truncate text-small leading-5 text-[var(--text-primary)]">
          {value}
        </p>
      </Tooltip>
    </div>
  );
}

function ActionDot({
  icon: Icon,
  label,
  allowed,
  onClick,
  menuItems,
}: {
  icon: LucideIcon;
  label: string;
  allowed: boolean;
  onClick?: () => void;
  menuItems?: { id: string; label: string; onSelect: () => void }[];
}) {
  const { t } = useTranslation("common");
  const dotClass = `flex size-8 items-center justify-center rounded-full border border-solid ${
    allowed
      ? "border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-[var(--text-primary)]"
      : "border-[var(--border-subtle)] bg-[var(--bg-tertiary)] text-[var(--text-disabled)]"
  }`;
  const liveDotClass = `${dotClass} cursor-pointer transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]`;
  const notPermitted = t("dataroom.notPermitted", "{{label}}: not permitted", { label });

  if (!allowed) {
    return (
      <Tooltip label={notPermitted}>
        <span aria-label={notPermitted} className={dotClass}>
          <Icon className="size-3.5" strokeWidth={2} aria-hidden />
        </span>
      </Tooltip>
    );
  }

  if (menuItems && menuItems.length > 0) {
    return (
      <Menu>
        <MenuTrigger aria-label={label} className={`${liveDotClass} data-[state=open]:bg-[var(--bg-tertiary)]`}>
          <Icon className="size-3.5" strokeWidth={2} aria-hidden />
        </MenuTrigger>
        <MenuContent align="start" className="max-w-[min(360px,calc(100vw-24px))]">
          {menuItems.map((item) => (
            <MenuItem key={item.id} truncate={false} onSelect={item.onSelect}>
              {item.label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
    );
  }

  return (
    <Tooltip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={!onClick}
        onClick={onClick}
        className={`${liveDotClass} disabled:cursor-not-allowed`}
      >
        <Icon className="size-3.5" strokeWidth={2} aria-hidden />
      </button>
    </Tooltip>
  );
}

function iconButtonClass() {
  return "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";
}

function SourceUrlSection({ documentId, currentUrl }: { documentId: string; currentUrl: string | null }) {
  const { t } = useTranslation("common");
  const [editing, setEditing] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [pending, setPending] = useState(false);
  const [savedUrl, setSavedUrl] = useState(currentUrl);

  useEffect(() => { setSavedUrl(currentUrl); }, [currentUrl]);

  const handleSave = async () => {
    if (!urlInput.trim()) return;
    setPending(true);
    const body = new FormData();
    body.set("intent", "attach-source-url");
    body.set("documentId", documentId);
    body.set("url", urlInput.trim());
    try {
      const res = await fetch("/dataroom", { method: "POST", body });
      if (res.ok) {
        setSavedUrl(urlInput.trim());
        setEditing(false);
      }
    } finally {
      setPending(false);
    }
  };

  if (savedUrl && !editing) {
    return (
      <div className="mt-2 flex items-center gap-1.5">
        <Link2 className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
        <a
          href={savedUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="min-w-0 truncate text-small text-[var(--accent-blue)] hover:underline"
        >
          {savedUrl}
        </a>
        <button
          type="button"
          className="shrink-0 rounded-[4px] text-small text-[var(--text-muted)] hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          onClick={() => { setUrlInput(savedUrl); setEditing(true); }}
        >
          {t("common.edit", "Edit")}
        </button>
      </div>
    );
  }

  return (
    <div className="mt-2">
      {!editing && (
        <button
          type="button"
          className="flex items-center gap-1.5 rounded-[4px] text-small text-[var(--text-muted)] hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          onClick={() => setEditing(true)}
        >
          <Link2 className="size-3.5" strokeWidth={2} aria-hidden />
          {t("dataroom.attachSourceUrl", "Attach source URL")}
        </button>
      )}
      {editing && (
        // Stacked: the column is too narrow for a URL field and two buttons on one line.
        <div className="flex flex-col gap-1.5">
          <Input
            size="sm"
            type="url"
            placeholder="https://..."
            aria-label={t("dataroom.sourceUrl", "Source URL")}
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !isImeComposing(e)) { e.preventDefault(); void handleSave(); } }}
            autoFocus
          />
          <div className="flex justify-end gap-1.5">
            <Button variant="secondary" size="xs" onClick={() => setEditing(false)}>
              {t("common.cancel", "Cancel")}
            </Button>
            <Button size="xs" isLoading={pending} disabled={!urlInput.trim()} onClick={() => void handleSave()}>
              {t("common.save", "Save")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function DataroomQuickView({
  resource,
  folderFiles,
  folders,
  ragConfig,
  embeddingModels,
  onRagSave,
  ragSaving = false,
  onOpenFull,
  onResourceAction,
  onClose,
}: {
  resource: DataroomResource | null;
  /** Files of the folder being viewed (folder resources only). */
  folderFiles: DataroomFile[];
  folders: DataroomFolder[];
  ragConfig: RagConfig | null;
  embeddingModels: EmbeddingModelOption[];
  onRagSave: (resourceId: string, next: RagConfig) => RagConfig | null | Promise<RagConfig | null>;
  ragSaving?: boolean;
  onOpenFull: (resource: DataroomResource) => void;
  onResourceAction: (action: ResourceAction, resource: DataroomResource, detail?: string) => void;
  onClose: () => void;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const [ragOpen, setRagOpen] = useState(false);
  const lastResourceRef = useRef<DataroomResource | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [, remountAfterClose] = useState(0);
  const scrollFade = useScrollFade<HTMLDivElement>();

  if (resource) lastResourceRef.current = resource;

  const displayResource = resource ?? lastResourceRef.current;
  const panelOpen = Boolean(resource);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (resource) return;

    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      lastResourceRef.current = null;
      remountAfterClose((n) => n + 1);
    }, PANEL_CLOSE_MS);
  }, [resource]);

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  useEffect(() => {
    setRagOpen(false);
  }, [displayResource?.id]);

  if (!displayResource) return null;

  const p = displayResource.permissions;
  const moveTargets =
    p.canMove && displayResource.type !== "connector"
      ? buildFolderMoveOptions(folders, displayResource)
      : [];
  const shareTargets =
    p.canShare && displayResource.type === "file"
      ? buildFolderMoveOptions(folders, displayResource)
      : [];
  const canRename =
    p.canEdit &&
    (displayResource.type === "file" ||
      (displayResource.type === "folder" && displayResource.folderKind === "user"));

  return (
    <aside
      aria-label={t("dataroom.quickView", "Quick View")}
      aria-hidden={!panelOpen}
      className="pointer-events-none absolute inset-y-0 right-0 z-10"
      style={{ width: PANEL_WIDTH }}
    >
      <div
        className={`pointer-events-auto flex h-full flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-elevation-1 ${
          panelOpen ? "translate-x-0" : "translate-x-full transition-transform duration-slow ease-standard"
        }`}
      >
          {/* Panel header - 48px, aligned with the search row */}
          <div className="box-border flex h-[48px] shrink-0 items-center justify-between gap-2 border-b border-solid border-[var(--border-subtle)] px-4">
            <p className="flex items-center gap-2 text-small font-medium text-[var(--text-primary)]">
              <Eye className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
              {t("dataroom.quickView", "Quick View")}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                className={iconButtonClass()}
                aria-label={
                  displayResource.type === "file"
                    ? t("dataroom.openFullPreview", "Open full preview")
                    : displayResource.type === "folder"
                      ? t("dataroom.openFolder", "Open folder")
                      : t("dataroom.openConnectorDir", "Open connector directory")
                }
                onClick={() => onOpenFull(displayResource)}
              >
                <ExternalLink className="size-4" strokeWidth={2} aria-hidden />
              </button>
              <button type="button" className={iconButtonClass()} aria-label={t("dataroom.closeQuickView", "Close quick view")} onClick={onClose}>
                <X className="size-4" strokeWidth={2} aria-hidden />
              </button>
            </div>
          </div>

          {/* Body */}
          <div ref={scrollFade.ref} style={scrollFade.style} className="min-h-0 flex-1 overflow-y-auto p-4">
            <div className="flex gap-3">
              {/* Small thumbnail */}
              {displayResource.type === "file" ? (
                <FileThumb
                  file={displayResource}
                  scale={0.14}
                  className="h-[140px] w-[108px] shrink-0 rounded-[8px] border border-solid border-[var(--border-subtle)] shadow-elevation-0"
                />
              ) : (
                <div className="flex h-[140px] w-[108px] shrink-0 items-center justify-center rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]" aria-hidden>
                  {displayResource.type === "folder" ? (
                    <Folder className="size-9 text-[var(--accent-blue)]" strokeWidth={1.5} />
                  ) : (
                    (() => {
                      const Icon = CONNECTOR_PROVIDER_ICON[displayResource.provider];
                      return <Icon className="size-9 text-[var(--text-secondary)]" strokeWidth={1.5} />;
                    })()
                  )}
                </div>
              )}

              {/* Metadata column */}
              <div className="min-w-0 flex-1">
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium uppercase leading-4 text-[var(--text-muted)]">
                  {displayResource.type === "file" && (
                    <>
                      <FileKindBadge kind={displayResource.kind} size={6} />
                      {FILE_KIND_LABEL[displayResource.kind]} {t("dataroom.file", "file")}
                    </>
                  )}
                  {displayResource.type === "folder" && (
                    <>
                      <Folder className="size-3.5" strokeWidth={2} aria-hidden />
                      {t("dataroom.folder", "Folder")} · {folderFiles.length} {folderFiles.length === 1 ? t("dataroom.file", "file") : t("dataroom.files", "files")}
                    </>
                  )}
                  {displayResource.type === "connector" && (
                    <>
                      {(() => {
                        const Icon = CONNECTOR_PROVIDER_ICON[displayResource.provider];
                        return <Icon className="size-3.5" strokeWidth={2} aria-hidden />;
                      })()}
                      {t("dataroom.connector", "Connector")}
                    </>
                  )}
                </p>
                <InlineResourceName
                  name={displayResource.name}
                  extension={
                    displayResource.type === "file"
                      ? lockedExtension(displayResource.name, displayResource.sourceFormat)
                      : ""
                  }
                  canEdit={canRename}
                  className="break-words text-paragraph font-semibold text-[var(--text-primary)]"
                  onRename={(next) => onResourceAction("rename", displayResource, next)}
                />
                {displayResource.type === "file" && (
                  <p className="mt-0.5 text-small leading-4 text-[var(--text-muted)]">
                    {formatDataroomBytes(displayResource.bytes)}
                  </p>
                )}
                {displayResource.type === "connector" && (
                  <Tooltip label={displayResource.account}>
                    <p className="mt-0.5 truncate text-small leading-4 text-[var(--text-muted)]">
                      {displayResource.account}
                    </p>
                  </Tooltip>
                )}
                <p className="mt-2 text-small text-[var(--text-secondary)]">
                  {displayResource.description}
                </p>

                {displayResource.type === "file" && (
                  <SourceUrlSection documentId={displayResource.id} currentUrl={displayResource.importSourceUrl ?? null} />
                )}

                {/* Permissions */}
                <div role="group" className="mt-3 flex items-center gap-1.5" aria-label={t("dataroom.quickActions", "Quick actions")}>
                  <ActionDot
                    icon={Eye}
                    label={t("dataroom.open", "Open")}
                    allowed
                    onClick={() => onOpenFull(displayResource)}
                  />
                  <ActionDot
                    icon={FolderInput}
                    label={t("dataroom.moveTo", "Move to…")}
                    allowed={p.canMove && displayResource.type !== "connector" && moveTargets.length > 0}
                    menuItems={moveTargets.map((option) => ({
                      id: option.id,
                      label: option.label,
                      onSelect: () => onResourceAction("move", displayResource, option.id),
                    }))}
                  />
                  <ActionDot
                    icon={Share2}
                    label={t("dataroom.shareTo", "Share to…")}
                    allowed={p.canShare && displayResource.type === "file" && shareTargets.length > 0}
                    menuItems={shareTargets.map((option) => ({
                      id: option.id,
                      label: option.label,
                      onSelect: () => onResourceAction("share", displayResource, option.id),
                    }))}
                  />
                  <ActionDot
                    icon={Trash2}
                    label={t("common.delete", "Delete")}
                    allowed={p.canDelete}
                    onClick={() => onResourceAction("delete", displayResource)}
                  />
                </div>
              </div>
            </div>

            {/* Metadata tiles */}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <MetaTile label={t("dataroom.owner", "Owner")} value={displayResource.owner} />
              <MetaTile label={t("dataroom.visibility", "Visibility")} value={displayResource.visibility} />
              <MetaTile label={t("dataroom.created", "Created")} value={formatDataroomDate(displayResource.createdAt, timeZone)} />
              <MetaTile label={t("dataroom.added", "Added")} value={formatDataroomDate(displayResource.addedAt, timeZone)} />
              <MetaTile
                label={displayResource.type === "connector" ? t("dataroom.connectedBy", "Connected by") : t("dataroom.uploadedBy", "Uploaded by")}
                value={displayResource.uploadedBy}
              />
              <MetaTile label={t("dataroom.updated", "Updated")} value={formatDataroomDate(displayResource.updatedAt, timeZone)} />
            </div>

            {displayResource.type === "file" && (
              <>
                <button
                  type="button"
                  aria-expanded={ragOpen}
                  onClick={() => setRagOpen((o) => !o)}
                  className="mt-4 flex w-full cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 py-2.5 text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <span className="flex items-center gap-2 text-small font-medium text-[var(--text-primary)]">
                    <SlidersHorizontal className="size-4 shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
                    {t("dataroom.ragSettings", "RAG settings")}
                  </span>
                  <ChevronDown
                    className={`size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-base ease-out ${ragOpen ? "rotate-180" : ""}`}
                    strokeWidth={2}
                    aria-hidden
                  />
                </button>

                {ragOpen && ragConfig && (
                  <div className="um-reveal mt-3">
                    <DataroomRagSettings
                      config={ragConfig}
                      embeddingModels={embeddingModels}
                      saving={ragSaving}
                      onSave={(next) => onRagSave(displayResource.id, next)}
                    />
                  </div>
                )}
              </>
            )}
          </div>
      </div>
    </aside>
  );
}
