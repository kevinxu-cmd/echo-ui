import { History, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { SIDEBAR_SECTION_ICON_STROKE } from "~/lib/sidebar-constants";
import { useScrollFade } from "~/lib/use-scroll-fade";

export type AgentSidebarVersion = {
  id: string;
  n: number;
  title: string;
  date: string;
  author: string;
  current?: boolean;
};

type AgentSidebarProps = {
  versions?: AgentSidebarVersion[];
  headVersionId?: string | null;
  selectedVersionId?: string | null;
  onSelectVersion?: (versionId: string | null) => void;
  onDeleteVersion?: (version: AgentSidebarVersion) => void;
  onRenameVersion?: (version: AgentSidebarVersion) => void;
};

function VersionRowMenu({
  version,
  onDelete,
  onRename,
}: {
  version: AgentSidebarVersion;
  onDelete?: () => void;
  onRename?: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          type="button"
          aria-label={`${version.title} actions`}
          className="inline-flex size-[28px] shrink-0 items-center justify-center rounded-[8px] text-[var(--text-disabled)] transition-[opacity,color,background-color] duration-base ease-out hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)] opacity-0 group-hover:opacity-100 focus-within:opacity-100 data-[state=open]:opacity-100 [.group[data-selected=true]_&]:opacity-100"
        >
          <MoreHorizontal className="size-4" strokeWidth={2} aria-hidden />
        </button>
      </MenuTrigger>
      <MenuContent align="end">
        {onRename ? (
          <MenuItem icon={<Pencil />} onSelect={onRename}>
            {t("common.rename", "Rename")}
          </MenuItem>
        ) : null}
        {onDelete ? (
          <MenuItem icon={<Trash2 />} destructive onSelect={onDelete}>
            {t("common.delete", "Delete")}
          </MenuItem>
        ) : null}
      </MenuContent>
    </Menu>
  );
}

/** An agent draft's previous versions, rendered inside AppSidebar on the agent editor. */
export function AgentSidebar({
  versions = [],
  headVersionId = null,
  selectedVersionId,
  onSelectVersion,
  onDeleteVersion,
  onRenameVersion,
}: AgentSidebarProps) {
  const { t } = useTranslation("common");
  const scrollFade = useScrollFade<HTMLDivElement>();
  const showVersionActions = Boolean(onDeleteVersion || onRenameVersion);

  return (
    <>
      <div className="w-full shrink-0 px-0">
        <div className="w-full border-t border-solid border-border-default" />
      </div>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[4px] overflow-hidden">
        <div className="flex h-[40px] w-full shrink-0 items-center gap-[8px] px-[8px]">
          <History
            className="size-4 shrink-0 text-[var(--text-secondary)]"
            size={16}
            strokeWidth={SIDEBAR_SECTION_ICON_STROKE}
            absoluteStrokeWidth
            aria-hidden
          />
          <span className="truncate text-small leading-[16px] tracking-body text-[var(--text-secondary)]">
            {t("agent.previousVersions", "Previous Versions")}
          </span>
        </div>

        <div
          ref={scrollFade.ref}
          style={scrollFade.style}
          className="flex min-h-0 flex-1 flex-col gap-[4px] overflow-y-auto pb-[8px]"
        >
          {versions.length > 0 ? (
            versions.map((v) => {
              const isHead = headVersionId ? v.id === headVersionId : v.current === true;
              const isSelected = isHead ? selectedVersionId == null : selectedVersionId === v.id;
              return (
                <div
                  key={`version-${v.id}`}
                  data-selected={isSelected ? "true" : undefined}
                  className={`group flex w-full shrink-0 items-center gap-[4px] overflow-hidden rounded-[10px] px-[4px] py-[2px] transition-colors duration-base ease-out ${
                    isSelected ? "bg-[var(--bg-tertiary)]" : "hover:bg-[var(--bg-elevated)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isHead) {
                        onSelectVersion?.(null);
                        return;
                      }
                      onSelectVersion?.(v.id);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-[8px] overflow-hidden rounded-[8px] px-[4px] py-[4px] text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                    aria-pressed={isSelected}
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
                      <span className="flex items-center gap-[6px]">
                        <span
                          className="truncate text-body font-semibold text-[var(--text-primary)]"
                        >
                          {v.title}
                        </span>
                        {isHead ? (
                          <span className="inline-flex shrink-0 items-center rounded-md shadow-elevation-0 bg-[var(--accent-green-tint)] px-[8px] py-[4px] text-caption font-medium leading-none text-[var(--accent-dark-green)]">
                            {t("agent.current", "Current")}
                          </span>
                        ) : null}
                      </span>
                      <span className="truncate text-[11px] leading-[14px] text-[var(--text-disabled)]">
                        {v.author} · {v.date}
                      </span>
                    </span>
                  </button>
                  {showVersionActions ? (
                    <VersionRowMenu
                      version={v}
                      onRename={onRenameVersion ? () => onRenameVersion(v) : undefined}
                      onDelete={onDeleteVersion ? () => onDeleteVersion(v) : undefined}
                    />
                  ) : null}
                </div>
              );
            })
          ) : (
            <p className="px-[8px] py-[6px] text-small leading-[16px] text-[var(--text-disabled)]">
              {t("agent.noPreviousVersions", "No previous versions yet.")}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
