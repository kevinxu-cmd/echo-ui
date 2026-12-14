/**
 * Browsable directory for a connected source, rendered in place of the main
 * grid (Drive-like tiles: folders navigate deeper, files can be imported into
 * the dataroom). Entries come from `POST /connectors/connections/{id}/browse`.
 */
import { useTranslation } from "react-i18next";
import { Ban, Check, ChevronRight, Download, Folder, Loader2 } from "lucide-react";
import {
  formatDataroomBytes,
  formatDataroomDate,
  googleNativeTypeLabel,
  isImportableMimeType,
  type ConnectorDirEntry,
  type ConnectorDirFile,
  type ConnectorDirFolder,
} from "~/components/dataroom/dataroom-data";
import { useTimeZone } from "~/hooks/use-time-zone";
import { FileKindBadge } from "~/components/dataroom/dataroom-cards";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { Card } from "~/components/ui/molecules/card";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { PRIMARY_BUTTON_SURFACE } from "~/components/ui/atoms/button";

/** Wider tiles than the main dataroom grid so remote file names stay readable. */
const CONNECTOR_DIR_GRID_CLASS =
  "grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-4";

const TILE_CLASS =
  "group relative box-border flex w-full min-h-[112px] cursor-pointer select-none flex-col gap-3 overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4 text-left transition-[border-color] duration-base ease-out hover:border-[var(--text-disabled)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

function DirHeading({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="mb-2 px-0.5 text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]"
    >
      {children}
    </p>
  );
}

function DirFolderTile({
  folder,
  folderOptions,
  suggestedFolderId,
  onOpen,
  onImport,
}: {
  folder: ConnectorDirFolder;
  folderOptions: { id: string; label: string }[];
  suggestedFolderId: string | null;
  onOpen: () => void;
  onImport: (targetFolderId: string) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="relative">
      <button
        type="button"
        className={TILE_CLASS}
        onClick={onOpen}
        aria-label={t("dataroom.openFolderNamed", "Open {{name}}", { name: folder.name })}
      >
        <div className="flex w-full items-start justify-between gap-2">
          <span
            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]"
            aria-hidden
          >
            <Folder className="size-4.5" strokeWidth={2} />
          </span>
          <ChevronRight
            className="size-4 shrink-0 text-[var(--text-disabled)] transition-transform duration-fast ease-out group-hover:translate-x-0.5"
            strokeWidth={2}
            aria-hidden
          />
        </div>
        <Tooltip label={folder.name}>
          <span
            className="line-clamp-3 text-body font-semibold leading-snug text-[var(--text-primary)]"
          >
            {folder.name}
          </span>
        </Tooltip>
      </button>
      <div className="absolute right-10 top-4">
        <ImportMenu
          name={folder.name}
          folderOptions={folderOptions}
          suggestedFolderId={suggestedFolderId}
          onImport={onImport}
        />
      </div>
    </div>
  );
}

function ImportMenu({
  name,
  folderOptions,
  suggestedFolderId,
  onImport,
}: {
  name: string;
  folderOptions: { id: string; label: string }[];
  suggestedFolderId: string | null;
  onImport: (targetFolderId: string) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <Menu>
      <MenuTrigger
        aria-label={t("dataroom.importFileInto", "Choose dataroom folder to import {{name}}", { name })}
        className={`${PRIMARY_BUTTON_SURFACE} flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-[8px] px-3 text-small font-medium transition-[background-color,transform] duration-fast ease-out active:scale-[0.97] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]`}
      >
        <Download className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
        {t("dataroom.import", "Import")}
      </MenuTrigger>
      <MenuContent align="end" className="max-w-[min(360px,calc(100vw-24px))]">
        <MenuLabel>{t("dataroom.importInto", "Import into")}</MenuLabel>
        {/* The folder browse was opened from is the checked row; every row imports. */}
        <MenuRadioGroup value={suggestedFolderId ?? ""}>
          {folderOptions.map((option) => (
            <MenuRadioItem key={option.id} value={option.id} onSelect={() => onImport(option.id)}>
              {option.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

function DirFileAction({
  file,
  imported,
  importing,
  folderOptions,
  suggestedFolderId,
  onImport,
  onUnsupported,
}: {
  file: ConnectorDirFile;
  imported: boolean;
  importing: boolean;
  folderOptions: { id: string; label: string }[];
  suggestedFolderId: string | null;
  onImport: (file: ConnectorDirFile, targetFolderId: string) => void;
  onUnsupported: (file: ConnectorDirFile) => void;
}) {
  const { t } = useTranslation("common");
  const importable = isImportableMimeType(file.mimeType);
  if (!importable) {
    return (
      <Tooltip
        label={t("dataroom.cantImportNative", "{{type}} has no downloadable content and can’t be imported.", {
          type: googleNativeTypeLabel(file.mimeType),
        })}
      >
        <button
          type="button"
          onClick={() => onUnsupported(file)}
          className="flex h-8 shrink-0 items-center gap-1 rounded-[8px] px-2 text-small font-medium text-[var(--text-disabled)] transition-colors duration-fast ease-out hover:bg-[var(--bg-secondary)] hover:text-[var(--text-secondary)]"
        >
          <Ban className="size-3.5" strokeWidth={2.5} aria-hidden />
          {t("dataroom.cantImport", "Can’t import")}
        </button>
      </Tooltip>
    );
  }
  if (imported) {
    return (
      <span className="flex h-8 shrink-0 items-center gap-1 px-2 text-small font-medium text-[var(--text-muted)]">
        <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
        {t("dataroom.imported", "Imported")}
      </span>
    );
  }
  if (importing) {
    return (
      <span className="flex h-8 shrink-0 items-center gap-1 px-2 text-small font-medium text-[var(--text-muted)]">
        <Loader2 className="size-3.5 animate-spin" strokeWidth={2.5} aria-hidden />
        {t("dataroom.importing", "Importing…")}
      </span>
    );
  }
  return (
    <ImportMenu
      name={file.name}
      folderOptions={folderOptions}
      suggestedFolderId={suggestedFolderId}
      onImport={(targetFolderId) => onImport(file, targetFolderId)}
    />
  );
}

function DirFileRow({
  file,
  imported,
  importing,
  folderOptions,
  suggestedFolderId,
  onImport,
  onUnsupported,
}: {
  file: ConnectorDirFile;
  imported: boolean;
  importing: boolean;
  folderOptions: { id: string; label: string }[];
  suggestedFolderId: string | null;
  onImport: (file: ConnectorDirFile, targetFolderId: string) => void;
  onUnsupported: (file: ConnectorDirFile) => void;
}) {
  const timeZone = useTimeZone();
  return (
    <Card padding="none" className={`${TILE_CLASS} cursor-default`}>
      <div className="flex min-w-0 items-start gap-3">
        <FileKindBadge kind={file.kind} size={8} />
        <div className="min-w-0 flex-1">
          <Tooltip label={file.name}>
            <p
              className="line-clamp-3 text-body font-semibold leading-snug text-[var(--text-primary)]"
            >
              {file.name}
            </p>
          </Tooltip>
          <p className="mt-1.5 text-small leading-4 text-[var(--text-secondary)]">
            {formatDataroomBytes(file.bytes)} · {formatDataroomDate(file.modifiedAt, timeZone)}
          </p>
        </div>
      </div>
      <div className="mt-auto flex justify-end">
        <DirFileAction
          file={file}
          imported={imported}
          importing={importing}
          folderOptions={folderOptions}
          suggestedFolderId={suggestedFolderId}
          onImport={onImport}
          onUnsupported={onUnsupported}
        />
      </div>
    </Card>
  );
}

export function DataroomConnectorDirectory({
  entries,
  query,
  sortByName,
  importedIds,
  importingIds,
  importFolderOptions,
  suggestedImportFolderId,
  onOpenFolder,
  onImport,
  onImportFolder,
  onUnsupported,
}: {
  entries: ConnectorDirEntry[];
  query: string;
  sortByName: boolean;
  importedIds: Set<string>;
  importingIds: Set<string>;
  importFolderOptions: { id: string; label: string }[];
  /** Folder to highlight in the import menu when the user opened browse from a dataroom folder. */
  suggestedImportFolderId: string | null;
  onOpenFolder: (folder: ConnectorDirFolder) => void;
  onImport: (file: ConnectorDirFile, targetFolderId: string) => void;
  onImportFolder: (folder: ConnectorDirFolder, targetFolderId: string) => void;
  /** Called when the user clicks an unimportable file, to surface a "not supported" alert. */
  onUnsupported: (file: ConnectorDirFile) => void;
}) {
  const { t } = useTranslation("common");
  const q = query.trim().toLowerCase();
  const matches = (name: string) => !q || name.toLowerCase().includes(q);

  const folders = entries.filter(
    (e): e is ConnectorDirFolder => e.type === "folder" && matches(e.name),
  );
  const files = entries.filter((e): e is ConnectorDirFile => e.type === "file" && matches(e.name));
  if (sortByName) {
    folders.sort((a, b) => a.name.localeCompare(b.name));
    files.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    files.sort((a, b) => Date.parse(b.modifiedAt) - Date.parse(a.modifiedAt));
  }

  if (folders.length === 0 && files.length === 0) {
    const emptyMsg = q
      ? t("dataroom.noMatchesQuery", {defaultValue: 'Nothing here matches "{{query}}".', query})
      : t("dataroom.directoryEmpty", "This directory is empty.");
    return (
      <p className="rounded-[10px] border border-dashed border-[var(--border-default)] px-4 py-10 text-center text-small text-[var(--text-muted)]">
        {emptyMsg}
      </p>
    );
  }

  return (
    <>
      {folders.length > 0 && (
        <section aria-label={t("dataroom.connectorFolders", "Connector folders")}>
          <DirHeading>{t("dataroom.folders", "Folders")}</DirHeading>
          <div className={CONNECTOR_DIR_GRID_CLASS}>
            {folders.map((folder) => (
              <DirFolderTile
                key={folder.id}
                folder={folder}
                folderOptions={importFolderOptions}
                suggestedFolderId={suggestedImportFolderId}
                onOpen={() => onOpenFolder(folder)}
                onImport={(targetFolderId) => onImportFolder(folder, targetFolderId)}
              />
            ))}
          </div>
        </section>
      )}
      {files.length > 0 && (
        <section aria-label={t("dataroom.connectorFiles", "Connector files")}>
          <DirHeading>{t("dataroom.filesHeading", "Files")}</DirHeading>
          <div className={CONNECTOR_DIR_GRID_CLASS}>
            {files.map((file) => (
              <DirFileRow
                key={file.id}
                file={file}
                imported={importedIds.has(file.id)}
                importing={importingIds.has(file.id)}
                folderOptions={importFolderOptions}
                suggestedFolderId={suggestedImportFolderId}
                onImport={onImport}
                onUnsupported={onUnsupported}
              />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
