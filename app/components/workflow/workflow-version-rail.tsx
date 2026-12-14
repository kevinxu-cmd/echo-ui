/**
 * Compact version ladder for the workflow draft AppSidebar
 * (`WorkflowSidebar`). Mirrors AgentSidebar versions styling.
 */

import { useTranslation } from "react-i18next";
import { MoreHorizontal, RotateCcw, Tag, Trash2 } from "lucide-react";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { draftVersionRailLabel, type DraftVersionRailItem } from "~/utils/draft-version-rail";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type WorkflowVersionRailProps = {
  versions: DraftVersionRailItem[];
  headVersionId: string | null;
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string | null) => void;
  onRestore?: (version: DraftVersionRailItem) => void;
  /** When true, Restore is available on non-head versions. */
  canRestore?: boolean;
  onRename?: (version: DraftVersionRailItem) => void;
  /** When true, a Rename action is available on every version. */
  canRename?: boolean;
  onDelete?: (version: DraftVersionRailItem) => void;
  /** When true, a Delete action is available on every version. */
  canDelete?: boolean;
  /** When set, version selection is inert and rows explain why via this title
   *  (browsing versions would remount the host's hidden canvas). */
  selectDisabledReason?: string | null;
};

function initialsFor(label: string): string {
  const parts = label
    .replace(/@.*$/, "")
    .split(/[\s.@_-]+/)
    .filter(Boolean);
  if (parts.length === 0) return "•";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

export function WorkflowVersionRail({
  versions,
  headVersionId,
  selectedVersionId,
  onSelectVersion,
  onRestore,
  canRestore = false,
  onRename,
  canRename = false,
  onDelete,
  canDelete = false,
  selectDisabledReason = null,
}: WorkflowVersionRailProps) {
  const { t } = useTranslation("common");
  const selectLocked = selectDisabledReason != null;
  if (versions.length === 0) {
    return (
      <p className="px-2 py-3 text-[12px] leading-[16px] text-[var(--text-disabled)]">
        {t("workflow.noVersionsYet", "No versions yet. Save the draft to create the first version.")}
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pb-3 pt-1">
      {versions.map((v) => {
        const isHead = headVersionId ? v.id === headVersionId : v.current === true;
        const isSelected = isHead ? (selectedVersionId == null || selectedVersionId === v.id) : selectedVersionId === v.id;
        const showRestore = canRestore && !isHead && onRestore != null;
        const showRename = canRename && onRename != null;
        const showDelete = canDelete && onDelete != null;
        const hasMenu = showRestore || showRename || showDelete;

        return (
          <div
            key={v.id}
            data-selected={isSelected ? "true" : undefined}
            className={`group flex w-full shrink-0 items-center gap-1 overflow-hidden rounded-[10px] px-1 py-0.5 transition-colors duration-base ease-out ${
              isSelected ? "bg-[var(--bg-tertiary)]" : "hover:bg-[var(--bg-elevated)]"
            }`}
          >
            <Tooltip label={selectDisabledReason ?? undefined}>
              <button
                type="button"
                onClick={() => {
                  if (selectLocked) return;
                  if (isHead) {
                    onSelectVersion(null);
                    return;
                  }
                  onSelectVersion(v.id);
                }}
                className={`flex min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-[8px] px-1.5 py-1.5 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                  selectLocked ? "cursor-not-allowed opacity-60" : ""
                }`}
                aria-disabled={selectLocked || undefined}
                aria-pressed={isSelected}
                aria-label={isHead ? t("workflow.currentVersionTitle", "Current version {{title}}", { title: v.title }) : t("workflow.selectVersionTitle", "Select version {{title}}", { title: v.title })}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5">
                    <span
                      className="truncate text-body font-semibold leading-[20px] text-[var(--text-primary)]"
                    >
                      {draftVersionRailLabel(v)}
                    </span>
                    {isHead ? (
                      <span className="inline-flex shrink-0 items-center rounded-md shadow-elevation-0 bg-[var(--accent-green-tint)] px-[8px] py-[4px] text-[10px] font-medium leading-none text-[var(--accent-dark-green)]">
                        {t("workflow.current", "Current")}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex items-center gap-1.5 truncate text-[11px] leading-[14px] text-[var(--text-disabled)]">
                    <span
                      className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--bg-tertiary)] text-[8px] font-semibold text-[var(--text-secondary)]"
                      aria-hidden
                    >
                      {initialsFor(v.author)}
                    </span>
                    <span className="truncate">
                      {v.author} · {v.date}
                    </span>
                  </span>
                </span>
              </button>
            </Tooltip>
            {hasMenu ? (
              <Menu>
                <MenuTrigger asChild>
                  <button
                    type="button"
                    className={`inline-flex size-7 shrink-0 items-center justify-center rounded-[6px] text-[var(--text-disabled)] transition-opacity duration-base ease-out hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] data-[state=open]:opacity-100 ${
                      isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                    }`}
                    aria-label={t("workflow.versionActions", "{{title}} actions", { title: v.title })}
                  >
                    <MoreHorizontal className="size-4" strokeWidth={2} aria-hidden />
                  </button>
                </MenuTrigger>
                <MenuContent align="end" className="w-44">
                  {showRestore ? (
                    // Restore commits onto head and reseeds the canvas, so it
                    // shares the select lock: outside Canvas mode it would
                    // remount the hidden canvas and destroy its undo stacks.
                    <Tooltip
                      side="left"
                      label={selectLocked ? t("workflow.switchToCanvasToRestore", "Switch to Canvas to restore versions") : undefined}
                    >
                      <MenuItem
                        icon={<RotateCcw />}
                        disabled={selectLocked}
                        className={selectLocked ? "data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50" : undefined}
                        onSelect={() => onRestore(v)}
                      >
                        {t("workflow.restoreAsHead", "Restore as head")}
                      </MenuItem>
                    </Tooltip>
                  ) : null}
                  {showRename ? (
                    <MenuItem icon={<Tag />} onSelect={() => onRename(v)}>
                      {t("workflow.rename", "Rename")}
                    </MenuItem>
                  ) : null}
                  {showDelete ? (
                    <MenuItem icon={<Trash2 />} destructive onSelect={() => onDelete(v)}>
                      {t("workflow.delete", "Delete")}
                    </MenuItem>
                  ) : null}
                </MenuContent>
              </Menu>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
