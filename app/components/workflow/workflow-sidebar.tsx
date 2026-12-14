import { History } from "lucide-react";

import { useTranslation } from "react-i18next";
import { WorkflowVersionRail } from "~/components/workflow/workflow-version-rail";
import { SIDEBAR_SECTION_ICON_STROKE } from "~/lib/sidebar-constants";
import type { DraftVersionRailItem } from "~/utils/draft-version-rail";

type WorkflowSidebarProps = {
  versions?: DraftVersionRailItem[];
  headVersionId?: string | null;
  selectedVersionId?: string | null;
  onSelectVersion: (versionId: string | null) => void;
  onRestoreVersion?: (version: DraftVersionRailItem) => void;
  onRenameVersion?: (version: DraftVersionRailItem) => void;
  onDeleteVersion?: (version: DraftVersionRailItem) => void;
  /** When set, version rows can't be selected and explain why via this title. */
  versionSelectDisabledReason?: string | null;
};

/** A workflow draft's previous versions, rendered inside AppSidebar on the workflow editor. */
export function WorkflowSidebar({
  versions = [],
  headVersionId = null,
  selectedVersionId = null,
  onSelectVersion,
  onRestoreVersion,
  onRenameVersion,
  onDeleteVersion,
  versionSelectDisabledReason = null,
}: WorkflowSidebarProps) {
  const { t } = useTranslation("common");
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
          <span className="truncate text-[12px] leading-[16px] tracking-[-0.3px] text-[var(--text-secondary)]">
            {t("workflow.sidebar.previousVersions", "Previous Versions")}
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden pb-[8px]">
          <WorkflowVersionRail
            versions={versions}
            headVersionId={headVersionId}
            selectedVersionId={selectedVersionId}
            onSelectVersion={onSelectVersion}
            onRestore={onRestoreVersion}
            canRestore
            onRename={onRenameVersion}
            canRename
            onDelete={onDeleteVersion}
            canDelete
            selectDisabledReason={versionSelectDisabledReason}
          />
        </div>
      </div>
    </>
  );
}
