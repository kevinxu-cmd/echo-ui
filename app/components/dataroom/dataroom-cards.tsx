/**
 * Dataroom resource cards: folder cards (2x2 file preview), file cards, and
 * folder-like connector cards. Selection follows the page-level model: click =
 * quick view, double click = open, shift-click = add to the selection tray.
 * Occupied cells in a folder card's preview grid use the same click model for
 * that file (click = quick view, double click = full preview).
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
} from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Check,
  FileCode2,
  FileJson2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderInput,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Pin,
  RotateCcw,
  Upload,
} from "lucide-react";
import { useTimeZone } from "~/hooks/use-time-zone";
import { ProviderIcon } from "~/components/icons/provider-icon";
import type { LucideIcon } from "lucide-react";
import { ResourceActionsMenu } from "~/components/dataroom/dataroom-resource-menu";
import { Card } from "~/components/ui/molecules/card";
import { DataroomDocumentMarkdown } from "~/components/dataroom/dataroom-preview-overlay";
import { SheetMarkdownTables } from "~/components/dataroom/sheet-grid";
import { PdfPageThumb } from "~/components/dataroom/dataroom-pdf-thumb";
import {
  documentFilePreviewPath,
  documentPreviewMode,
  formatDataroomDate,
  lockedExtension,
  type ConnectorProviderId,
  type DataroomConnector,
  type DataroomFile,
  type DataroomFileKind,
  type DataroomFolder,
  type DataroomResource,
} from "~/components/dataroom/dataroom-data";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

/* ------------------------------------------------------------------ */
/* Shared bits                                                         */
/* ------------------------------------------------------------------ */

/**
 * Shared resource grid: auto-fills the row so cards stretch to the container
 * edge (4 across at the reference desktop width).
 */
export const RESOURCE_GRID_CLASS =
  "grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-[17px]";

export type ResourceAction =
  | "edit"
  | "rename"
  | "move"
  | "pin"
  | "share"
  | "preview"
  | "download"
  | "delete"
  | "add-file"
  | "upload-folder"
  | "add-folder"
  | "retry"
  | "reextract"
  | "attach-url";

export type ResourceHandlers = {
  folders: DataroomFolder[];
  onResourceClick: (resource: DataroomResource, event: ReactMouseEvent) => void;
  onResourceDoubleClick: (resource: DataroomResource, event: ReactMouseEvent) => void;
  /** `detail` is the target folder id for move, or the new name for rename. */
  onResourceAction: (
    action: ResourceAction,
    resource: DataroomResource,
    detail?: string,
  ) => void;
};

const NAME_CLASS =
  "truncate text-body font-semibold leading-5 text-[var(--text-primary)]";

/** Click the name to rename when the caller has edit permission. */
export function InlineResourceName({
  name,
  extension = "",
  canEdit,
  onRename,
  className,
  style,
}: {
  name: string;
  extension?: string;
  canEdit: boolean;
  onRename: (next: string) => void;
  className?: string;
  style?: CSSProperties;
}) {
  const { t } = useTranslation("common");
  const nameClass = className ?? NAME_CLASS;
  const base = extension ? name.slice(0, name.length - extension.length) : name;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(base);
  const inputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLSpanElement>(null);
  const editingRef = useRef(false);
  const draftRef = useRef(draft);
  const nameRef = useRef(name);
  const baseRef = useRef(base);
  const extensionRef = useRef(extension);

  useEffect(() => {
    setDraft(base);
    baseRef.current = base;
    extensionRef.current = extension;
  }, [base, extension]);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  useEffect(() => {
    editingRef.current = editing;
    if (editing) inputRef.current?.select();
  }, [editing]);

  const cancel = () => {
    if (!editingRef.current) return;
    editingRef.current = false;
    setDraft(baseRef.current);
    setEditing(false);
  };

  const commit = useCallback(() => {
    if (!editingRef.current) return;
    editingRef.current = false;
    const ext = extensionRef.current;
    const typed = draftRef.current.trim();
    const next =
      ext && typed.toLowerCase().endsWith(ext.toLowerCase())
        ? typed.slice(0, typed.length - ext.length).trimEnd()
        : typed;
    const full = next + ext;
    setEditing(false);
    if (next && full !== nameRef.current) onRename(full);
    else setDraft(baseRef.current);
  }, [onRename]);

  useEffect(() => {
    if (!editing) return;
    const onPointerDown = (e: PointerEvent) => {
      const editor = editorRef.current ?? inputRef.current;
      if (!editor || !(e.target instanceof Node) || editor.contains(e.target)) return;
      commit();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [editing, commit]);

  const stopCardActivation = (e: ReactMouseEvent | KeyboardEvent) => {
    e.stopPropagation();
  };

  if (!canEdit) {
    return (
      <Tooltip label={name}>
        <p className={nameClass} style={style}>
          {name}
        </p>
      </Tooltip>
    );
  }

  if (editing) {
    const input = (
      <input
        ref={inputRef}
        type="text"
        value={draft}
        aria-label={t("dataroom.rename", "Rename")}
        className={`${nameClass} min-w-0 w-full rounded-[6px] border border-solid border-[var(--accent-orange)] bg-[var(--bg-primary)] px-1.5 py-0.5 focus:outline-none`}
        style={style}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onClick={stopCardActivation}
        onDoubleClick={stopCardActivation}
        onKeyDown={(e) => {
          stopCardActivation(e);
          if (e.key === "Enter" && !isImeComposing(e)) {
            e.preventDefault();
            commit();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
      />
    );
    if (!extension) return input;
    return (
      <span ref={editorRef} className="flex min-w-0 w-full items-center gap-0.5">
        {input}
        <span className={`${nameClass} shrink-0 text-[var(--text-muted)]`} style={style}>
          {extension}
        </span>
      </span>
    );
  }

  return (
    <Tooltip label={t("dataroom.renameItem", "Rename {{name}}", { name })}>
      <button
        type="button"
        className={`${nameClass} min-w-0 max-w-full cursor-text rounded-[6px] px-0.5 text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]`}
        style={style}
        onClick={(e) => {
          stopCardActivation(e);
          setEditing(true);
        }}
        onDoubleClick={stopCardActivation}
      >
        <span className="block truncate">{name}</span>
      </button>
    </Tooltip>
  );
}

/** One glyph per file kind, shared with the composer's dataroom picker. */
export const KIND_ICON: Record<DataroomFileKind, LucideIcon> = {
  pdf: FileText,
  docx: FileText,
  md: FileText,
  json: FileJson2,
  image: ImageIcon,
  spreadsheet: FileSpreadsheet,
  code: FileCode2,
};

const KIND_TINT: Record<DataroomFileKind, string> = {
  pdf: "text-[var(--accent-red)] bg-[var(--accent-red-tint)]",
  docx: "text-[var(--accent-blue)] bg-[var(--accent-blue-tint)]",
  md: "text-[var(--accent-purple)] bg-[var(--accent-purple-tint)]",
  json: "text-[var(--accent-yellow)] bg-[var(--accent-yellow-tint)]",
  image: "text-[var(--accent-green)] bg-[var(--accent-green-tint)]",
  spreadsheet: "text-[var(--accent-green)] bg-[var(--accent-green-tint)]",
  code: "text-[var(--accent-purple)] bg-[var(--accent-purple-tint)]",
};

export function FileKindBadge({ kind, size = 8 }: { kind: DataroomFileKind; size?: 6 | 8 }) {
  const Icon = KIND_ICON[kind];
  return (
    // span: rendered inside <p> contexts (quick view type line), div is invalid there
    <span
      className={`flex shrink-0 items-center justify-center rounded-lg ${KIND_TINT[kind]} ${
        size === 8 ? "size-8" : "size-6"
      }`}
      aria-hidden
    >
      <Icon className={size === 8 ? "size-4" : "size-3.5"} strokeWidth={2} />
    </span>
  );
}

/** Real brand logos for each dataroom connector, via the shared registry.
 *  Values are components (not Lucide refs) so existing
 *  `const Icon = CONNECTOR_PROVIDER_ICON[p]; <Icon .../>` call sites keep working
 *  unchanged. `strokeWidth` is accepted for call-site compatibility but ignored
 *  (brand logos are multicolor artwork). */
type ConnectorIconProps = { size?: number; className?: string; strokeWidth?: number };

export const CONNECTOR_PROVIDER_ICON: Record<
  ConnectorProviderId,
  (props: ConnectorIconProps) => ReactElement
> = {
  "google-drive": ({ size, className }) => (
    <ProviderIcon slug="google-drive" size={size} className={className} />
  ),
  sharepoint: ({ size, className }) => (
    <ProviderIcon slug="sharepoint" size={size} className={className} />
  ),
  onedrive: ({ size, className }) => (
    <ProviderIcon slug="onedrive" size={size} className={className} />
  ),
  dropbox: ({ size, className }) => (
    <ProviderIcon slug="dropbox" size={size} className={className} />
  ),
  s3: ({ size, className }) => <ProviderIcon slug="s3" size={size} className={className} />,
  custom: ({ size, className }) => (
    <ProviderIcon slug="custom" size={size} className={className} />
  ),
};

/** Miniature rendered document used inside folder tiles and file cards. */
export function FileThumb({
  file,
  scale,
  className,
  previewUrl: previewUrlProp,
}: {
  file: DataroomFile;
  scale: number;
  className?: string;
  /** Override the default same-origin preview path (full preview loader). */
  previewUrl?: string | null;
}) {
  const previewMode = documentPreviewMode(file.name, file.sourceFormat, file.hasPreviewPdf);
  const previewUrl =
    previewUrlProp ??
    (previewMode === "markdown" || (!file.hasStoredOriginal && !file.hasPreviewPdf)
      ? null
      : documentFilePreviewPath(file.id));

  if (previewMode === "image") {
    if (previewUrl) {
      return (
        <div
          className={`relative overflow-hidden bg-[var(--bg-secondary)] ${className ?? ""}`}
          aria-hidden
        >
          <img src={previewUrl} alt="" className="size-full object-cover object-center" />
        </div>
      );
    }
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden bg-[var(--accent-blue-tint)] ${className ?? ""}`}
        aria-hidden
      >
        <ImageIcon className="size-6 text-[var(--accent-blue)]" strokeWidth={1.5} />
      </div>
    );
  }

  if (previewMode === "pdf") {
    const fallbackClassName =
      file.kind === "docx"
        ? "bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]"
        : "bg-[var(--accent-red-tint)] text-[var(--accent-red)]";
    if (previewUrl) {
      return (
        <PdfPageThumb
          previewUrl={previewUrl}
          fallbackClassName={fallbackClassName}
          className={className}
        />
      );
    }
    return (
      <div
        className={`relative flex items-center justify-center overflow-hidden ${fallbackClassName} ${className ?? ""}`}
        aria-hidden
      >
        <FileText className="size-6" strokeWidth={1.5} />
      </div>
    );
  }

  if (file.kind === "spreadsheet") {
    if (!file.content) {
      return (
        <div
          className={`relative flex items-center justify-center overflow-hidden bg-[var(--accent-green-tint)] ${className ?? ""}`}
          aria-hidden
        >
          <FileSpreadsheet className="size-6 text-[var(--accent-green)]" strokeWidth={1.5} />
        </div>
      );
    }
    return (
      <div className={`relative overflow-hidden bg-[var(--bg-primary)] ${className ?? ""}`} aria-hidden>
        <div
          className="pointer-events-none absolute left-0 top-0"
          style={{ width: `calc(100% / ${scale})`, transform: `scale(${scale})`, transformOrigin: "top left" }}
        >
          <div className="box-border bg-[var(--bg-primary)] px-3 pb-4 pt-3">
            <SheetMarkdownTables text={file.content} />
          </div>
        </div>
      </div>
    );
  }

  if (file.kind === "code") {
    return (
      <div className={`relative overflow-hidden bg-[var(--bg-inverse)] p-2 ${className ?? ""}`} aria-hidden>
        <pre className="font-mono tracking-mono text-[5px] leading-[8px] text-[var(--text-inverse)] opacity-80">
          {file.content.replace(/```\w*\n?/g, "")}
        </pre>
      </div>
    );
  }
  return (
    <div className={`relative overflow-hidden bg-[var(--bg-primary)] ${className ?? ""}`} aria-hidden>
      <div
        className="pointer-events-none absolute left-0 top-0"
        style={{ width: `calc(100% / ${scale})`, transform: `scale(${scale})`, transformOrigin: "top left" }}
      >
        <div className="box-border bg-[var(--bg-primary)] px-6 pb-8 pt-6">
          <DataroomDocumentMarkdown text={file.content} />
        </div>
      </div>
    </div>
  );
}

/**
 * Shared upload trigger for folder tiles: opens the local file picker for that folder.
 */
function FolderUploadButton({
  folder,
  onResourceAction,
  triggerClassName,
  trigger,
  ariaLabel,
}: {
  folder: DataroomFolder;
  onResourceAction: ResourceHandlers["onResourceAction"];
  triggerClassName: string;
  trigger: React.ReactNode;
  ariaLabel?: string;
}) {
  const { t } = useTranslation("common");
  return (
    <button
      type="button"
      className={triggerClassName}
      aria-label={ariaLabel ?? t("dataroom.uploadTo", "Upload to {{name}}", { name: folder.name })}
      onClick={(e) => {
        e.stopPropagation();
        onResourceAction("add-file", folder);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {trigger}
    </button>
  );
}

/** Matches FileCard: 200px preview block + footer row (same grid height empty or not). */
const ADD_TILE_CLASS =
  "relative box-border flex w-full cursor-pointer flex-col overflow-hidden rounded-[12px] border border-dashed border-[var(--border-default)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:border-[var(--text-disabled)] hover:text-[var(--text-primary)] active:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

const ADD_TILE_SHELL_CLASS =
  "relative box-border flex h-full w-full flex-col overflow-hidden rounded-[12px] bg-transparent";

const ADD_SHORTCUT_BUTTON_CLASS =
  "flex min-h-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-[var(--border-default)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:border-[var(--text-disabled)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

function AddActionTileContent({
  icon: Icon,
  label,
}: {
  icon: LucideIcon;
  label: string;
}) {
  return (
    <>
      <div className="pointer-events-none h-[200px] shrink-0 px-3 pt-3" aria-hidden />
      <div className="pointer-events-none shrink-0 px-3 pb-3 pt-2" aria-hidden>
        <div className="h-8" />
      </div>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
        <Icon className="size-5" strokeWidth={2} aria-hidden />
        <span className="text-small font-medium">
          {label}
        </span>
      </div>
    </>
  );
}

/** Dashed tile in an open folder's grid that opens the local file picker. */
export function AddResourceTile({
  folder,
  onResourceAction,
}: {
  folder: DataroomFolder;
  onResourceAction: ResourceHandlers["onResourceAction"];
}) {
  const { t } = useTranslation("common");
  return (
    <FolderUploadButton
      folder={folder}
      onResourceAction={onResourceAction}
      triggerClassName={ADD_TILE_CLASS}
      trigger={<AddActionTileContent icon={Upload} label={t("dataroom.uploadFiles", "Upload files")} />}
    />
  );
}

function FolderDirectoryUploadButton({
  folder,
  onResourceAction,
  triggerClassName,
  trigger,
}: {
  folder: DataroomFolder;
  onResourceAction: ResourceHandlers["onResourceAction"];
  triggerClassName: string;
  trigger: React.ReactNode;
}) {
  const { t } = useTranslation("common");
  return (
    <button
      type="button"
      className={triggerClassName}
      aria-label={t("dataroom.uploadFolderInto", "Upload folder into {{name}}", { name: folder.name })}
      onClick={(e) => {
        e.stopPropagation();
        onResourceAction("upload-folder", folder);
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {trigger}
    </button>
  );
}

/** Dashed shortcut in the folders grid: upload folder (top) + new folder (bottom) in one tile. */
export function AddFolderShortcutsCard({
  folder,
  onCreateFolder,
  onResourceAction,
}: {
  folder: DataroomFolder;
  onCreateFolder: () => void;
  onResourceAction: ResourceHandlers["onResourceAction"];
}) {
  const { t } = useTranslation("common");
  return (
    <div className={`${ADD_TILE_SHELL_CLASS} relative`}>
      <div className="pointer-events-none h-[200px] shrink-0 px-3 pt-3" aria-hidden />
      <div className="pointer-events-none shrink-0 px-3 pb-3 pt-2" aria-hidden>
        <div className="h-8" />
      </div>
      <div className="absolute inset-0 flex flex-col gap-2 p-3">
        <FolderDirectoryUploadButton
          folder={folder}
          onResourceAction={onResourceAction}
          triggerClassName={`${ADD_SHORTCUT_BUTTON_CLASS} w-full`}
          trigger={
            <>
              <FolderInput className="size-4" strokeWidth={2} aria-hidden />
              <span className="text-small font-medium leading-[16px]">
                {t("dataroom.uploadFolder", "Upload folder")}
              </span>
            </>
          }
        />
        <button
          type="button"
          aria-label={t("dataroom.newFolder", "New folder")}
          className={`${ADD_SHORTCUT_BUTTON_CLASS} w-full`}
          onClick={onCreateFolder}
        >
          <FolderPlus className="size-4" strokeWidth={2} aria-hidden />
          <span className="text-small font-medium leading-[16px]">
            {t("dataroom.newFolder", "New folder")}
          </span>
        </button>
      </div>
    </div>
  );
}

/** Dashed mini-tile inside folder cards (2×2 preview grid). */
const FOLDER_BLANK_TILE_CLASS =
  "flex h-[83px] w-full cursor-pointer items-center justify-center rounded-[8px] border border-dashed border-[var(--border-default)] bg-[var(--bg-secondary)] text-[var(--text-disabled)] transition-colors duration-fast ease-out hover:border-[var(--text-disabled)] hover:text-[var(--text-secondary)] active:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

const FOLDER_PREVIEW_FILE_TILE_BASE =
  "relative h-[83px] w-full cursor-pointer rounded-[8px] border border-solid transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

/** Resting tiles use the default border; hover strengthens it. */
const FOLDER_PREVIEW_FILE_TILE_RESTING =
  "border-[var(--border-default)] hover:border-[var(--border-strong)]";

/** Selected tiles fill with bg-tertiary and inset the thumb so the fill reads as a frame. */
const FOLDER_PREVIEW_FILE_TILE_SELECTED =
  "bg-[var(--bg-tertiary)] border-[var(--border-strong)] p-1";

/** One occupied cell in a folder card's 2×2 preview grid. */
function FolderPreviewFileTile({
  file,
  selected,
  onResourceClick,
  onResourceDoubleClick,
}: {
  file: DataroomFile;
  selected: boolean;
  onResourceClick: ResourceHandlers["onResourceClick"];
  onResourceDoubleClick: ResourceHandlers["onResourceDoubleClick"];
}) {
  const { t } = useTranslation("common");
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={
        selected
          ? t("dataroom.cardFileSelected", "{{name}}, file, selected", { name: file.name })
          : t("dataroom.cardFile", "{{name}}, file", { name: file.name })
      }
      aria-pressed={selected}
      className={`${FOLDER_PREVIEW_FILE_TILE_BASE} ${
        selected ? FOLDER_PREVIEW_FILE_TILE_SELECTED : FOLDER_PREVIEW_FILE_TILE_RESTING
      }`}
      onClick={(e) => {
        e.stopPropagation();
        onResourceClick(file, e);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onResourceDoubleClick(file, e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onResourceClick(file, e as unknown as ReactMouseEvent);
        }
      }}
    >
      <FileThumb
        file={file}
        scale={0.13}
        className={`size-full ${selected ? "rounded-[5px]" : "rounded-[8px]"}`}
      />
    </div>
  );
}

function SelectionBadge({ selected }: { selected: boolean }) {
  if (!selected) return null;
  return (
    <div
      className="absolute left-2 top-2 z-10 flex size-5 items-center justify-center rounded-full bg-[var(--accent-orange)] text-[var(--text-inverse)] shadow-elevation-1 motion-safe:animate-[um-pop_var(--duration-fast)_var(--ease-out)_both]"
      aria-hidden
    >
      <Check className="size-3" strokeWidth={3} />
    </div>
  );
}

const CARD_BASE =
  "group relative box-border flex select-none flex-col overflow-hidden rounded-[12px] border border-solid text-left shadow-elevation-0 transition-[border-color,background-color,box-shadow] duration-fast ease-out hover:shadow-elevation-1 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] cursor-pointer";

/**
 * Card chrome by state. Each branch owns its background so it can override the
 * others - a plain `bg-*` can't beat another at equal specificity, so the base
 * no longer hard-codes one. `active` = this resource's quick view is open.
 */
function cardBorder(selected: boolean, active = false) {
  if (selected) {
    return "border-[var(--accent-orange)] ring-1 ring-[var(--accent-orange)] bg-[var(--bg-primary)]";
  }
  if (active) {
    return "border-[var(--border-default)] bg-[var(--bg-tertiary)]";
  }
  return "border-[var(--border-subtle)] bg-[var(--bg-primary)] hover:border-[var(--border-default)] hover:bg-[var(--bg-hover)]";
}

/* ------------------------------------------------------------------ */
/* Folder card                                                         */
/* ------------------------------------------------------------------ */

export function FolderCard({
  folder,
  files,
  selected,
  active,
  selectionSet,
  folders,
  onResourceClick,
  onResourceDoubleClick,
  onResourceAction,
  tour,
}: {
  folder: DataroomFolder;
  files: DataroomFile[];
  selected: boolean;
  /** This folder's quick view is the one currently open. */
  active?: boolean;
  /** `data-tour` anchor for the first-visit tour (`~/lib/tours`). */
  tour?: string;
  /** Ids currently in the selection tray; lights up matching preview tiles. */
  selectionSet?: Set<string>;
} & ResourceHandlers) {
  const { t } = useTranslation("common");
  const previews = [...files]
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
    .slice(0, 4);
  const blankCount = Math.max(0, 4 - previews.length);


  return (
    <Card
      padding="none"
      role="button"
      tabIndex={0}
      aria-label={t("dataroom.cardFolder", "{{name}}, folder, {{count}} files", { name: folder.name, count: folder.documentCount })}
      data-resource-id={folder.id}
      data-tour={tour}
      className={`${CARD_BASE} ${cardBorder(selected, active)} w-full`}
      onClick={(e) => onResourceClick(folder, e)}
      onDoubleClick={(e) => {
        e.preventDefault();
        onResourceDoubleClick(folder, e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onResourceClick(folder, e as unknown as ReactMouseEvent);
        }
      }}
    >
      <SelectionBadge selected={selected} />

      <div className="grid grid-cols-2 gap-1 p-2 pb-2">
        {previews.map((file) => (
          <FolderPreviewFileTile
            key={file.id}
            file={file}
            selected={selectionSet?.has(file.id) ?? false}
            onResourceClick={onResourceClick}
            onResourceDoubleClick={onResourceDoubleClick}
          />
        ))}
        {Array.from({ length: blankCount }).map((_, i) => (
          <FolderUploadButton
            key={`blank-${i}`}
            folder={folder}
            onResourceAction={onResourceAction}
            triggerClassName={FOLDER_BLANK_TILE_CLASS}
            trigger={<Upload className="size-5" strokeWidth={2} aria-hidden />}
            ariaLabel={`Upload to ${folder.name}`}
          />
        ))}
      </div>

      <div className="flex items-center gap-2 px-3 pb-4 pt-1">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]" aria-hidden>
          <Folder className="size-4" strokeWidth={2} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <InlineResourceName
              name={folder.name}
              canEdit={folder.permissions.canEdit}
              onRename={(next) => onResourceAction("rename", folder, next)}
            />
            {folder.pinned && (
              <Pin className="size-3 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
            )}
          </div>
          <div className="flex items-center gap-2 text-small leading-4 text-[var(--text-secondary)]">
            <span className="shrink-0">{folder.documentCount} {folder.documentCount === 1 ? t("dataroom.file", "file") : t("dataroom.files", "files")}</span>
            {folder.folderCount > 0 && (
              <span className="shrink-0">{folder.folderCount} {folder.folderCount === 1 ? t("dataroom.folder", "folder") : t("dataroom.folderPlural", "folders")}</span>
            )}
          </div>
        </div>
        <div
          className="flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <ResourceActionsMenu
            resource={folder}
            folders={folders}
            onResourceAction={onResourceAction}
          />
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* File card                                                           */
/* ------------------------------------------------------------------ */

export function FileCard({
  file,
  selected,
  active,
  processing,
  folders,
  onResourceClick,
  onResourceDoubleClick,
  onResourceAction,
}: {
  file: DataroomFile;
  selected: boolean;
  /** This file's quick view is the one currently open. */
  active?: boolean;
  /** Live ingestion state; overrides `file.processing` while jobs are tracked (null = ready). */
  processing?: "in_progress" | "failed" | null;
} & ResourceHandlers) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const status = processing === undefined ? (file.processing ?? null) : processing;
  const inProgress = status === "in_progress";
  const failed = status === "failed";

  return (
    <Card
      padding="none"
      role="button"
      tabIndex={inProgress ? -1 : 0}
      aria-label={
        inProgress
          ? t("dataroom.cardFileProcessing", "{{name}}, file, processing", { name: file.name })
          : failed
            ? t("dataroom.cardFileFailed", "{{name}}, file, processing failed", { name: file.name })
            : t("dataroom.cardFile", "{{name}}, file", { name: file.name })
      }
      aria-disabled={inProgress || undefined}
      data-resource-id={file.id}
      className={`${CARD_BASE} ${cardBorder(selected, active)} w-full ${
        inProgress ? "pointer-events-none opacity-60" : ""
      }`}
      onClick={(e) => onResourceClick(file, e)}
      onDoubleClick={(e) => onResourceDoubleClick(file, e)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onResourceClick(file, e as unknown as ReactMouseEvent);
        }
      }}
    >
      <SelectionBadge selected={selected} />

      <div className="px-3 pt-3">
        <FileThumb
          file={file}
          scale={0.22}
          className="h-[200px] w-full rounded-[8px] border border-solid border-[var(--border-subtle)]"
        />
      </div>

      <div className="flex min-w-0 items-center gap-2 px-3 pb-3 pt-2">
        {inProgress ? (
          <span
            className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
            aria-hidden
          >
            <Loader2 className="size-4 animate-spin" strokeWidth={2} />
          </span>
        ) : failed ? (
          // Hovering the card flips the failure badge into the retry control.
          <button
            type="button"
            aria-label={t("dataroom.retryProcessing", "Retry processing {{name}}", { name: file.name })}
            className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--accent-red-tint)] text-[var(--accent-red)] transition-colors duration-fast ease-out hover:bg-[var(--accent-red)] hover:text-[var(--text-inverse)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            onClick={(e) => {
              e.stopPropagation();
              onResourceAction("retry", file);
            }}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            <AlertTriangle className="size-4 group-hover:hidden" strokeWidth={2} aria-hidden />
            <RotateCcw className="hidden size-4 group-hover:block" strokeWidth={2} aria-hidden />
          </button>
        ) : (
          <FileKindBadge kind={file.kind} />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <InlineResourceName
              name={file.name}
              extension={lockedExtension(file.name, file.sourceFormat)}
              canEdit={!inProgress && file.permissions.canEdit}
              onRename={(next) => onResourceAction("rename", file, next)}
            />
            {file.pinned && (
              <Pin className="size-3 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
            )}
          </div>
          {inProgress ? (
            <p className="truncate text-small leading-4 text-[var(--text-secondary)]">
              {t("dataroom.processingChunking", "Processing - chunking & embedding…")}
            </p>
          ) : failed ? (
            <button
              type="button"
              tabIndex={-1}
              className="block w-fit max-w-full cursor-pointer truncate text-small leading-4 text-[var(--accent-red)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              onClick={(e) => {
                e.stopPropagation();
                onResourceAction("retry", file);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <span className="group-hover:hidden">{t("dataroom.processingFailed", "Processing failed")}</span>
              <span className="hidden font-medium group-hover:inline">{t("dataroom.retry", "Retry")}</span>
            </button>
          ) : (
            <p className="truncate text-small leading-4 text-[var(--text-secondary)]">
              {t("dataroom.addedOn", "Added {{date}}", { date: formatDataroomDate(file.addedAt, timeZone) })}
            </p>
          )}
        </div>
        <div onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
          <ResourceActionsMenu
            resource={file}
            folders={folders}
            onResourceAction={onResourceAction}
          />
        </div>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Connector cards (folder-like row tiles)                             */
/* ------------------------------------------------------------------ */

/**
 * Connected source shown in the main grid, as prominent as a folder: each one
 * opens a browsable directory. No status colors here - pending or expired
 * connectors live in the connectors panel instead.
 */
export function ConnectorCard({
  connector,
  selected,
  folders,
  onResourceClick,
  onResourceDoubleClick,
  onResourceAction,
}: {
  connector: DataroomConnector;
  selected: boolean;
} & ResourceHandlers) {
  const { t } = useTranslation("common");
  const Icon = CONNECTOR_PROVIDER_ICON[connector.provider];
  return (
    <Card
      padding="none"
      role="button"
      tabIndex={0}
      aria-label={t("dataroom.cardConnector", "{{name}} connector, opens its directory", { name: connector.name })}
      data-resource-id={connector.id}
      className={`group relative box-border flex w-full cursor-pointer select-none items-center gap-2 overflow-hidden rounded-[12px] border border-solid bg-[var(--bg-primary)] px-3 py-2.5 text-left transition-[border-color,background-color] duration-base ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${cardBorder(selected)}`}
      onClick={(e) => onResourceClick(connector, e)}
      onDoubleClick={(e) => onResourceDoubleClick(connector, e)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onResourceClick(connector, e as unknown as ReactMouseEvent);
        }
      }}
    >
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-tertiary)] text-[var(--text-primary)]"
        aria-hidden
      >
        <Icon className="size-4" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <Tooltip label={connector.name}>
            <p
              className="truncate text-body font-semibold leading-5 text-[var(--text-primary)]"
            >
              {connector.name}
            </p>
          </Tooltip>
          {connector.pinned && (
            <Pin className="size-3 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          )}
        </div>
        <Tooltip label={connector.account}>
          <p className="truncate text-small leading-4 text-[var(--text-secondary)]">
            {connector.account}
          </p>
        </Tooltip>
      </div>
      {selected && (
        <Check className="size-3.5 shrink-0 text-[var(--accent-orange)]" strokeWidth={3} aria-hidden />
      )}
      <div onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <ResourceActionsMenu
          resource={connector}
          folders={folders}
          onResourceAction={onResourceAction}
        />
      </div>
    </Card>
  );
}
