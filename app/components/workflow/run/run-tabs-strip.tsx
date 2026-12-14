/**
 * Cursor-style file tabs for open runs: the app's first real `role="tablist"`.
 * Selection follows focus (arrow keys move AND select); Delete/Backspace
 * closes the focused tab and moves focus to its neighbor. The "+" picker lists
 * recent runs - for drafts that degrades to "active run + runs opened this
 * session" until the draft run-list endpoint lands (backend ask #1).
 */

import { useEffect, useRef } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Plus, X } from "lucide-react";

import { useTranslation } from "react-i18next";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { runStatusChip } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** One open run's tab. */
export type RunTabItem = {
  runId: string;
  /** The run's name, such as "Run 12". */
  label: string;
  /** When the run started, such as "2h ago", or null while it loads. */
  sublabel: string | null;
  /** The run's status, which colors the tab's dot; null while it loads, which shows a muted dot. */
  status: WorkflowRunStatus | null;
  /** True while the run is live, which pulses the dot. */
  streaming: boolean;
};

/** A run the plus button's menu offers to open. */
export type RunPickerItem = {
  runId: string;
  /** The run's name, such as "Run 9". */
  label: string;
  /** The run's status, which colors its dot in the menu. */
  status: WorkflowRunStatus | null;
};

/** Dot color comes from runStatusChip so the strip can never drift from the
 *  chip mapping; null status (tab still seeding) renders muted. */
function statusDotColor(status: WorkflowRunStatus | null): string {
  return status != null ? runStatusChip(status).color : "var(--text-muted)";
}

function StatusDot({
  status,
  streaming = false,
}: {
  status: WorkflowRunStatus | null;
  streaming?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "size-[7px] shrink-0 rounded-full",
        streaming && "motion-safe:animate-pulse",
      )}
      style={{ backgroundColor: statusDotColor(status) }}
    />
  );
}

/**
 * The row of tabs at the top of a workflow's Run view, one for each open run:
 * a dot in the run's status color, the run's name, and when it started. Click
 * a tab to show its run, or its close button to close it; the plus button at
 * the end opens a menu of recent runs to open another.
 *
 * The arrow keys, Home, and End move between tabs and show the run they land
 * on, and Delete or Backspace closes the focused tab. When more runs are open
 * than fit, the strip scrolls sideways instead of shrinking the tabs.
 */
export function RunTabsStrip({
  tabs,
  activeRunId,
  onActivate,
  onClose,
  picker,
  trailing,
}: {
  /** The open runs, in tab order. */
  tabs: RunTabItem[];
  /** The run whose tab is selected, or null when none is. */
  activeRunId: string | null;
  /** Called with a run's id when the reader selects its tab. */
  onActivate: (runId: string) => void;
  /** Called with a run's id when the reader closes its tab. */
  onClose: (runId: string) => void;
  /**
   * The plus button's menu: the recent runs it lists, the text it shows when
   * there are none, and what happens when the reader picks one.
   */
  picker: {
    recent: RunPickerItem[];
    emptyCopy: string;
    onPick: (runId: string) => void;
  };
  /** A slot at the right edge, after the plus button, such as for a Compare button. */
  trailing?: ReactNode;
}) {
  const { t } = useTranslation("common");
  const tabRefs = useRef(new Map<string, HTMLDivElement>());
  const pendingFocusRef = useRef<string | null>(null);

  useEffect(() => {
    const runId = pendingFocusRef.current;
    if (runId == null) return;
    pendingFocusRef.current = null;
    tabRefs.current.get(runId)?.focus();
  }, [tabs]);

  const activeIndex = tabs.findIndex((t) => t.runId === activeRunId);
  // Roving tabindex: the selected tab is the strip's single tab stop; when
  // nothing is selected yet the first tab takes it.
  const tabStopIndex = activeIndex >= 0 ? activeIndex : tabs.length > 0 ? 0 : -1;

  const moveTo = (index: number) => {
    const tab = tabs[index];
    if (!tab) return;
    tabRefs.current.get(tab.runId)?.focus();
    if (tab.runId !== activeRunId) onActivate(tab.runId);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>, index: number) => {
    switch (event.key) {
      case "ArrowRight":
        moveTo((index + 1) % tabs.length);
        break;
      case "ArrowLeft":
        moveTo((index - 1 + tabs.length) % tabs.length);
        break;
      case "Home":
        moveTo(0);
        break;
      case "End":
        moveTo(tabs.length - 1);
        break;
      case "Enter":
      case " ":
        onActivate(tabs[index].runId);
        break;
      case "Delete":
      case "Backspace": {
        const neighbor = tabs[index + 1] ?? tabs[index - 1];
        pendingFocusRef.current = neighbor?.runId ?? null;
        onClose(tabs[index].runId);
        break;
      }
      default:
        return;
    }
    event.preventDefault();
  };

  return (
    <div className="flex h-9 shrink-0 items-end gap-1 border-b border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] pl-2 pr-1.5">
      <div
        role="tablist"
        aria-label={t("workflow.openRuns", "Open runs")}
        aria-orientation="horizontal"
        className="flex min-w-0 flex-1 items-end gap-px overflow-x-auto"
      >
        {tabs.map((tab, index) => {
          const isActive = tab.runId === activeRunId;
          return (
            <Tooltip key={tab.runId} label={[tab.label, tab.sublabel].filter(Boolean).join(" · ")}>
              <div
                ref={(node) => {
                  if (node) tabRefs.current.set(tab.runId, node);
                  else tabRefs.current.delete(tab.runId);
                }}
                role="tab"
                aria-selected={isActive}
                tabIndex={index === tabStopIndex ? 0 : -1}
                onClick={() => onActivate(tab.runId)}
                onKeyDown={(event) => handleTabKeyDown(event, index)}
                className={cn(
                  "group flex h-[30px] max-w-[260px] shrink-0 cursor-pointer select-none items-center border-t border-x border-solid border-[var(--color-border-subtle)] gap-1.5 rounded-t-[8px] px-2.5 outline-none transition-colors focus-visible:shadow-[var(--shadow-focus)]",
                  isActive
                    ? "bg-[var(--bg-primary)] text-[var(--text-primary)]"
                    : "text-[var(--text-secondary)] hover:bg-[color-mix(in_srgb,var(--bg-primary)_45%,transparent)] hover:text-[var(--text-primary)]",
                )}
              >
                <StatusDot status={tab.status} streaming={tab.streaming} />
                <span className="min-w-0 truncate text-[12px] font-medium">{tab.label}</span>
                {tab.sublabel != null ? (
                  <span className="shrink-0 whitespace-nowrap text-[11px] text-[var(--text-muted)]">
                    {tab.sublabel}
                  </span>
                ) : null}
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={t("workflow.closeRun", "Close run")}
                  onClick={(event) => {
                    event.stopPropagation();
                    onClose(tab.runId);
                  }}
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-[4px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]",
                    !isActive && "opacity-0 focus-visible:opacity-100 group-hover:opacity-100",
                  )}
                >
                  <X className="size-3" strokeWidth={2} aria-hidden />
                </button>
              </div>
            </Tooltip>
          );
        })}
      </div>

      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            aria-label={t("workflow.openARun", "Open a run")}
            className="mb-[3px] flex size-6 shrink-0 items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <Plus className="size-4" strokeWidth={2} aria-hidden />
          </button>
        </MenuTrigger>
        <MenuContent align="end" className="max-h-[320px] overflow-y-auto">
          {picker.recent.length === 0 ? (
            <div className="px-3 py-4 text-center text-[12px] text-[var(--text-muted)]">
              {picker.emptyCopy}
            </div>
          ) : (
            picker.recent.map((run) => (
              <MenuItem
                key={run.runId}
                onSelect={() => picker.onPick(run.runId)}
                icon={<StatusDot status={run.status} />}
              >
                <span className="truncate">{run.label}</span>
              </MenuItem>
            ))
          )}
        </MenuContent>
      </Menu>

      {trailing}
    </div>
  );
}
