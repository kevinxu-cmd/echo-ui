/**
 * Empty-agent inspector for the workflow editor panel host — the "Assign an
 * Agent" body shown when an agent node has no library playbook selected yet.
 * The host owns the panel chrome (width, border, back header); this is the body.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, LayoutGrid, Plus } from "lucide-react";
import type { WorkflowLibraryAgentOption } from "~/components/workflow/canvas-model";
import {
  WorkflowAgentPickerOptions,
  WORKFLOW_AGENT_ICON_BADGE_CLASS,
  WORKFLOW_INVERSE_BG,
  WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS,
  WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS,
} from "~/components/workflow/canvas";
import { MENU_SURFACE_CLASS } from "~/components/ui/molecules/menu";
import { cn } from "~/utils/cn";

/**
 * The inspector body for an agent node that has no agent yet: an "Assign an
 * Agent" placeholder and a Pick from Library button, which opens the list of
 * agents, with your agents and tool agent templates in separate groups.
 *
 * The editor panel supplies the chrome around it (width, border, and header);
 * this is only the body.
 */
export function WorkflowAgentAssignPanel({
  libraryOptions,
  integrationOptions,
  onAssignFromLibrary,
}: {
  libraryOptions: WorkflowLibraryAgentOption[];
  /** Tool agent templates, listed in the picker's Tool Agent Templates group. */
  integrationOptions: WorkflowLibraryAgentOption[];
  onAssignFromLibrary: (option: WorkflowLibraryAgentOption) => void;
}) {
  const { t } = useTranslation("common");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const libraryWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!libraryOpen) return;
    const close = (e: PointerEvent) => {
      const el = libraryWrapRef.current;
      if (el && !el.contains(e.target as Node)) setLibraryOpen(false);
    };
    document.addEventListener("pointerdown", close, true);
    return () => document.removeEventListener("pointerdown", close, true);
  }, [libraryOpen]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden" aria-label={t("workflow.assignAnAgent", "Assign an Agent")}>
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto border-b border-solid border-[var(--color-border-subtle)] px-4 pb-[13px] pt-3">
        <p className={`${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} text-[var(--text-muted)]`}>Agent</p>
        <div className="w-full rounded-[10px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-tertiary)] px-[5px] py-1">
          <div className="flex items-center gap-2">
            <div className={`size-6 rounded-[8px] ${WORKFLOW_AGENT_ICON_BADGE_CLASS}`}>
              <Plus className="size-[14px] shrink-0 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
            </div>
            <p className={`${WORKFLOW_SIDEBAR_HEADING_TITLE_CLASS} text-[var(--text-secondary)]`}>
              {t("workflow.assignAnAgent", "Assign an Agent")}
            </p>
          </div>
        </div>
        <p className={`${WORKFLOW_SIDEBAR_HEADING_SUBTITLE_CLASS} text-[var(--text-muted)]`}>
          {t("workflow.assignAgentDesc", "This node needs an agent to run. Choose one from your library below.")}
        </p>

        <div className="relative flex w-full flex-col gap-2 pt-2" ref={libraryWrapRef}>
          <button
            type="button"
            aria-expanded={libraryOpen}
            aria-haspopup="listbox"
            onClick={() => setLibraryOpen((o) => !o)}
            className="flex w-full items-center gap-2 rounded-[10px] border border-solid border-[var(--border-default)] p-[9px] text-left transition-colors hover:opacity-95 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            style={{ backgroundColor: WORKFLOW_INVERSE_BG }}
          >
            <div
              className="flex size-8 shrink-0 items-center justify-center rounded-[6.4px] border border-solid border-[var(--text-secondary)] p-px"
              style={{ backgroundColor: WORKFLOW_INVERSE_BG }}
            >
              <LayoutGrid className="size-[19px] text-[var(--text-inverse)]" strokeWidth={2} aria-hidden />
            </div>
            <span className="flex min-w-0 flex-1 flex-col gap-0">
              <span
                className="text-body font-medium leading-[1.4] text-[var(--text-inverse)]"
              >
                {t("workflow.pickFromLibrary", "Pick from Library")}
              </span>
              <span
                className="text-small font-medium leading-[1.25] text-[var(--text-inverse)]/70"
              >
                {t("workflow.chooseAgentFromLibrary", "Choose an agent from your library")}
              </span>
            </span>
            <ChevronDown
              className={`size-5 shrink-0 text-[var(--text-inverse)]/90 transition-transform duration-base ease-out ${libraryOpen ? "rotate-180" : ""}`}
              strokeWidth={2}
              aria-hidden
            />
          </button>

          {libraryOpen ? (
            <div
              className={cn("absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto", MENU_SURFACE_CLASS)}
              role="listbox"
              aria-label={t("workflow.libraryAgents", "Library agents")}
            >
              <WorkflowAgentPickerOptions
                libraryOptions={libraryOptions}
                integrationOptions={integrationOptions}
                onPick={(opt) => {
                  onAssignFromLibrary(opt);
                  setLibraryOpen(false);
                }}
              />
            </div>
          ) : null}

        </div>
      </div>
    </div>
  );
}
