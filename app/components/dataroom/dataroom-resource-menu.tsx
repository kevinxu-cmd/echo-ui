/**
 * The one definition of the dataroom's resource actions menu.
 *
 * Three surfaces render the same items: the kebab on a card, the kebab in the
 * selection tray, and the right-click menu on the grid. Multi-selection gates
 * every action on the INTERSECTION of the selection (see
 * `bulkSelectionEligibility`) rather than acting on whichever subset happens to
 * be permitted.
 */
import {
  Check,
  Download,
  Eye,
  FileSearch,
  FolderInput,
  LinkIcon,
  Lock,
  MoreVertical,
  Share2,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";

import {
  buildBulkFolderMoveOptions,
  buildBulkFolderShareOptions,
  buildFolderMoveOptions,
  bulkBlockedReasons,
  describeResourceSelection,
  bulkSelectionEligibility,
  type BulkAction,
  type DataroomFile,
  type DataroomFolder,
  type DataroomResource,
} from "~/components/dataroom/dataroom-data";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { Tooltip } from "~/components/ui/molecules/tooltip";

import type { ResourceAction } from "./dataroom-cards";

export type BulkResourceAction = (
  action: BulkAction,
  resources: DataroomResource[],
  targetFolderId?: string,
) => void;

const MENU_PANEL_CLASS = "max-w-[min(360px,calc(100vw-24px))]";

export const MENU_TRIGGER_CLASS =
  "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] active:bg-[var(--bg-secondary)] data-[state=open]:bg-[var(--bg-tertiary)] data-[state=open]:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

export function canReextract(resource: DataroomResource): boolean {
  return (
    resource.type === "file" &&
    resource.hasStoredOriginal &&
    ["pdf", "doc", "docx", "xlsx", "xls", "csv"].includes(
      (resource.sourceFormat ?? "").toLowerCase(),
    )
  );
}

/** True when this resource has at least one action to offer. */
export function hasResourceMenuItems(resource: DataroomResource): boolean {
  const p = resource.permissions;
  if (resource.type === "connector") return p.canDelete;
  // Every folder can be downloaded, so a folder always has something to offer.
  return true;
}

/** Muted row explaining why the actions below it are unavailable. Not an item: it cannot be focused. */
function BlockedReason({ reason }: { reason: string }) {
  return (
    <div className="flex items-center gap-2 px-2.5 py-1.5 text-small text-[var(--text-muted)]">
      {/* The 16px box lines the text up with the item labels. */}
      <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">
        <Lock className="size-[13px]" strokeWidth={2} />
      </span>
      {reason}
    </div>
  );
}

/** "Move to…" for one resource: the folder it sits in is the checked row. */
function MoveToSub({
  targets,
  onMove,
}: {
  targets: { id: string; label: string; selected?: boolean }[];
  onMove: (folderId: string) => void;
}) {
  const { t } = useTranslation("common");
  const label = t("dataroom.moveTo", "Move to…");
  if (targets.length === 0) {
    return (
      <MenuItem icon={<FolderInput aria-hidden />} disabled>
        {label}
      </MenuItem>
    );
  }
  return (
    <MenuSub>
      <MenuSubTrigger icon={<FolderInput aria-hidden />}>{label}</MenuSubTrigger>
      <MenuSubContent className={MENU_PANEL_CLASS}>
        <MenuRadioGroup value={targets.find((option) => option.selected)?.id ?? ""}>
          {targets.map((option) => (
            <MenuRadioItem key={option.id} value={option.id} truncate={false} onSelect={() => onMove(option.id)}>
              {option.label}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuSubContent>
    </MenuSub>
  );
}

function SingleResourceItems({
  resource,
  folders,
  onResourceAction,
}: {
  resource: DataroomResource;
  folders: DataroomFolder[];
  onResourceAction: (action: ResourceAction, resource: DataroomResource, detail?: string) => void;
}) {
  const { t } = useTranslation("common");
  const p = resource.permissions;
  const deleteItem = (disabled?: boolean) => (
    <MenuItem
      icon={<Trash2 aria-hidden />}
      destructive
      disabled={disabled}
      onSelect={() => onResourceAction("delete", resource)}
    >
      {t("common.delete", "Delete")}
    </MenuItem>
  );
  const downloadItem = (
    <MenuItem icon={<Download aria-hidden />} onSelect={() => onResourceAction("download", resource)}>
      {t("dataroom.download", "Download")}
    </MenuItem>
  );

  if (resource.type === "connector") {
    if (!p.canDelete) return null;
    return (
      <MenuItem icon={<Trash2 aria-hidden />} destructive onSelect={() => onResourceAction("delete", resource)}>
        {t("dataroom.disconnect", "Disconnect")}
      </MenuItem>
    );
  }

  if (resource.type === "folder" && resource.folderKind === "system") {
    return (
      <>
        {downloadItem}
        {p.canDelete ? (
          <>
            <MenuSeparator />
            {deleteItem()}
          </>
        ) : null}
      </>
    );
  }

  const moveTargets = p.canMove ? buildFolderMoveOptions(folders, resource) : [];
  const move = p.canMove ? (
    <MoveToSub targets={moveTargets} onMove={(folderId) => onResourceAction("move", resource, folderId)} />
  ) : null;

  if (resource.type === "folder") {
    return (
      <>
        {downloadItem}
        {move}
        {p.canDelete ? (
          <>
            <MenuSeparator />
            {deleteItem()}
          </>
        ) : null}
      </>
    );
  }

  const readOnly = !p.canEdit && !p.canDelete && !p.canMove && !p.canShare;
  const shareTargets = p.canShare ? buildFolderMoveOptions(folders, resource) : [];
  const shareLabel = t("dataroom.shareTo", "Share to…");
  return (
    <>
      <MenuItem icon={<Eye aria-hidden />} onSelect={() => onResourceAction("preview", resource)}>
        {t("dataroom.preview", "Preview")}
      </MenuItem>
      {readOnly && (
        <>
          <BlockedReason reason={t("dataroom.readOnlyForYou", "Read-only for you")} />
          <MenuSeparator />
        </>
      )}
      {move}
      {p.canShare ? (
        shareTargets.length > 0 ? (
          <MenuSub>
            <MenuSubTrigger icon={<Share2 aria-hidden />}>{shareLabel}</MenuSubTrigger>
            <MenuSubContent className={MENU_PANEL_CLASS}>
              {shareTargets.map((option) => (
                <MenuItem
                  key={option.id}
                  truncate={false}
                  onSelect={() => onResourceAction("share", resource, option.id)}
                >
                  {option.label}
                </MenuItem>
              ))}
            </MenuSubContent>
          </MenuSub>
        ) : (
          <MenuItem icon={<Share2 aria-hidden />} disabled>
            {shareLabel}
          </MenuItem>
        )
      ) : null}
      <MenuItem icon={<LinkIcon aria-hidden />} onSelect={() => onResourceAction("attach-url", resource)}>
        {t("dataroom.attachSourceUrl", "Attach source URL")}
      </MenuItem>
      {p.canEdit && canReextract(resource) ? (
        <MenuItem icon={<FileSearch aria-hidden />} onSelect={() => onResourceAction("reextract", resource)}>
          {t("dataroom.reextract", "Read again")}
        </MenuItem>
      ) : null}
      <MenuSeparator />
      {deleteItem(!p.canDelete)}
    </>
  );
}

function BulkResourceItems({
  resources,
  folders,
  onBulkAction,
}: {
  resources: DataroomResource[];
  folders: DataroomFolder[];
  onBulkAction: BulkResourceAction;
}) {
  const { t, i18n } = useTranslation("common");
  const eligibility = bulkSelectionEligibility(resources);
  const moveTargets = eligibility.move.enabled
    ? buildBulkFolderMoveOptions(folders, resources)
    : [];
  const files = resources.filter((r): r is DataroomFile => r.type === "file");
  const shareTargets = eligibility.share.enabled
    ? buildBulkFolderShareOptions(folders, files)
    : [];
  const blockedReasons = bulkBlockedReasons(resources);
  const moveLabel = t("dataroom.moveTo", "Move to…");
  const shareLabel = t("dataroom.shareTo", "Share to…");

  return (
    <>
      <MenuLabel>{t("common.nSelected", "{{count}} selected", { count: resources.length })}</MenuLabel>
      {blockedReasons.map((reason) => (
        <BlockedReason key={reason} reason={reason} />
      ))}
      {eligibility.move.enabled && moveTargets.length > 0 ? (
        <MenuSub>
          <MenuSubTrigger icon={<FolderInput aria-hidden />}>{moveLabel}</MenuSubTrigger>
          <MenuSubContent className={MENU_PANEL_CLASS}>
            {moveTargets.map((option) => (
              <MenuItem key={option.id} truncate={false} onSelect={() => onBulkAction("move", resources, option.id)}>
                {option.label}
              </MenuItem>
            ))}
          </MenuSubContent>
        </MenuSub>
      ) : (
        <Tooltip
          side="left"
          label={
            eligibility.move.reason ??
            (eligibility.move.enabled ? t("dataroom.noDestinationFolders", "No destination folders available") : undefined)
          }
        >
          <MenuItem icon={<FolderInput aria-hidden />} disabled>
            {moveLabel}
          </MenuItem>
        </Tooltip>
      )}
      {eligibility.share.enabled && shareTargets.length > 0 ? (
        <MenuSub>
          <MenuSubTrigger icon={<Share2 aria-hidden />}>{shareLabel}</MenuSubTrigger>
          <MenuSubContent className={MENU_PANEL_CLASS}>
            {shareTargets.map((option) => (
              <MenuItem
                key={option.id}
                // Marks folders every selected file is already in; the invisible check keeps the labels in one column.
                icon={<Check aria-hidden className={option.selected ? undefined : "invisible"} />}
                truncate={false}
                onSelect={() => onBulkAction("share", resources, option.id)}
              >
                {option.label}
              </MenuItem>
            ))}
          </MenuSubContent>
        </MenuSub>
      ) : (
        <Tooltip side="left" label={eligibility.share.reason ?? undefined}>
          <MenuItem icon={<Share2 aria-hidden />} disabled>
            {shareLabel}
          </MenuItem>
        </Tooltip>
      )}
      <MenuSeparator />
      <Tooltip side="left" label={eligibility.delete.reason ?? undefined}>
        <MenuItem
          icon={<Trash2 aria-hidden />}
          destructive
          disabled={!eligibility.delete.enabled}
          onSelect={() => onBulkAction("delete", resources)}
        >
          {t("dataroom.deleteSelection", "Delete {{what}}", { what: describeResourceSelection(resources, t, i18n.language) })}
        </MenuItem>
      </Tooltip>
    </>
  );
}

/**
 * Menu body for one resource or a whole selection. Rendered inside whichever
 * shell the surface provides: a `MenuContent` panel for the kebabs, the
 * pointer-anchored one for right-click.
 */
export function ResourceMenuItems({
  resources,
  folders,
  onResourceAction,
  onBulkAction,
}: {
  resources: DataroomResource[];
  folders: DataroomFolder[];
  onResourceAction: (action: ResourceAction, resource: DataroomResource, detail?: string) => void;
  onBulkAction: BulkResourceAction;
}) {
  if (resources.length === 0) return null;
  if (resources.length === 1) {
    return (
      <SingleResourceItems
        resource={resources[0]}
        folders={folders}
        onResourceAction={onResourceAction}
      />
    );
  }
  return (
    <BulkResourceItems resources={resources} folders={folders} onBulkAction={onBulkAction} />
  );
}

/** Kebab on a resource card. */
export function ResourceActionsMenu({
  resource,
  folders,
  onResourceAction,
  triggerClassName,
}: {
  resource: DataroomResource;
  folders: DataroomFolder[];
  onResourceAction: (action: ResourceAction, resource: DataroomResource, detail?: string) => void;
  triggerClassName?: string;
}) {
  const { t } = useTranslation("common");
  if (!hasResourceMenuItems(resource)) return null;
  return (
    <Menu>
      <MenuTrigger
        className={triggerClassName ?? MENU_TRIGGER_CLASS}
        aria-label={t("dataroom.actionsFor", "Actions for {{name}}", { name: resource.name })}
      >
        <MoreVertical className="size-4" strokeWidth={2} aria-hidden />
      </MenuTrigger>
      <MenuContent align="end" className={MENU_PANEL_CLASS}>
        <SingleResourceItems
          resource={resource}
          folders={folders}
          onResourceAction={onResourceAction}
        />
      </MenuContent>
    </Menu>
  );
}

/** Kebab in the selection tray: the same actions, applied to everything selected. */
export function SelectionActionsMenu({
  resources,
  folders,
  onResourceAction,
  onBulkAction,
  triggerClassName,
}: {
  resources: DataroomResource[];
  folders: DataroomFolder[];
  onResourceAction: (action: ResourceAction, resource: DataroomResource, detail?: string) => void;
  onBulkAction: BulkResourceAction;
  triggerClassName?: string;
}) {
  const { t } = useTranslation("common");
  if (resources.length === 0) return null;
  return (
    <Menu>
      <MenuTrigger
        className={triggerClassName ?? MENU_TRIGGER_CLASS}
        aria-label={t("dataroom.actionsForSelection", "Actions for {{count}} selected items", { count: resources.length })}
      >
        <MoreVertical className="size-4" strokeWidth={2} aria-hidden />
      </MenuTrigger>
      <MenuContent align="end" className={MENU_PANEL_CLASS}>
        <ResourceMenuItems
          resources={resources}
          folders={folders}
          onResourceAction={onResourceAction}
          onBulkAction={onBulkAction}
        />
      </MenuContent>
    </Menu>
  );
}
