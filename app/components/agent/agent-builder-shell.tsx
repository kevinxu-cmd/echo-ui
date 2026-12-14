import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import { AgentStepNav, type StepDef, type StepId } from "./agent-step-nav";
import { PageHeader } from "~/components/ui/molecules/page-header";
import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { agentLibraryHref, libraryPageCopy } from "~/lib/tool-agent";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { VersionPopover, type VersionListProps } from "~/components/library/version-list";

export type { StepDef, StepId } from "./agent-step-nav";

export type AgentPageState = "published-view" | "draft-editor";

export type AgentVersion = {
  id: string;
  n: number;
  group: string;
  date: string;
  author: string;
  current?: boolean;
};

export type AgentDraft = {
  id: string;
  name: string;
  basedOnVersion: number;
  editedLabel: string;
  visibility: "personal" | "team" | "org";
  mine: boolean;
};

interface OverflowMenuProps {
  pageState: AgentPageState;
  canManage: boolean;
  onFork?: () => void;
  onAbandon: () => void;
  onDeleteVersion: () => void;
  /** Page-specific entries, e.g. listing a published agent. */
  extraItems?: OverflowItem[];
}

type OverflowItem = {
  label: string;
  icon: Lucide.LucideIcon;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
};

function OverflowMenu({
  pageState,
  canManage,
  onFork,
  onAbandon,
  onDeleteVersion,
  extraItems = [],
}: OverflowMenuProps) {
  const { t } = useTranslation("common");
  const items: OverflowItem[] = [
    {
      label: t("agent.forkAsDraft", "Fork as my draft"),
      icon: Lucide.GitFork,
      onClick: onFork ?? (() => {}),
      disabled: !onFork,
    },
    // Before the destructive entries, which always close the list.
    ...extraItems,
    ...(pageState === "published-view" && canManage
      ? [
          {
            label: t("common.delete", "Delete"),
            icon: Lucide.Trash2,
            onClick: onDeleteVersion,
            danger: true,
          } satisfies OverflowItem,
        ]
      : []),
    ...(pageState === "draft-editor" && canManage
      ? [{ label: t("agent.discardChanges", "Discard changes"), icon: Lucide.Trash2, onClick: onAbandon, danger: true } satisfies OverflowItem]
      : []),
  ];

  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label={t("agent.actions", "Agent actions")}
          className="size-8 shrink-0 rounded-[8px] text-[var(--text-secondary)] ease-standard hover:text-[var(--text-primary)] active:bg-transparent"
        >
          <Lucide.MoreHorizontal className="size-5" strokeWidth={2} aria-hidden />
        </Button>
      </MenuTrigger>
      <MenuContent align="end">
        {items.map((item) => (
          <Tooltip key={item.label} label={item.title} side="left">
            <MenuItem
              icon={<item.icon />}
              disabled={item.disabled}
              destructive={item.danger}
              onSelect={item.onClick}
              className={item.disabled ? "cursor-not-allowed text-[var(--text-disabled)] data-[highlighted]:bg-transparent" : undefined}
            >
              {item.label}
            </MenuItem>
          </Tooltip>
        ))}
      </MenuContent>
    </Menu>
  );
}

const RIGHT_PANEL_MIN = 360;
const RIGHT_PANEL_DEFAULT = 380;
const CENTER_MIN = 440;
const SEPARATOR_WIDTH = 4;
const NUDGE_PX = 16;
const LS_KEY = "agent-builder-right-width";
const LS_KEY_PUBLISHED = "agent-published-right-width";

/** SSR-safe localStorage read — returns null on server or when key is absent. */
function readStoredWidth(key: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

/** SSR-safe localStorage write. */
function writeStoredWidth(key: string, w: number): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, String(w));
  } catch {
    // ignore quota errors
  }
}

export interface AgentBuilderShellProps {
  pageState: AgentPageState;
  selectedVersion: string | null;

  breadcrumb: { agentName: string; toolAgent: boolean };
  headVersion?: string | null;
  /** With the `publish-clash` flag: the version chip opens this list of the draft's versions and publishes. */
  versionList?: VersionListProps;
  lastEditedLabel: string;

  onEdit: () => void;
  onSaveDraft?: () => void;
  onPublish?: () => void;
  onAbandon?: () => void;
  onDeleteVersion?: () => void;
  onFork?: () => void;
  /** Published view only: adds an Open in chat button, which starts a chat with this agent selected. */
  onOpenInChat?: () => void;
  canManage?: boolean;
  /** Hide the overflow (⋯) menu, for example when the published view opens from a chat. */
  showMenu?: boolean;
  /**
   * Replaces Edit on the published view. A community agent is somebody else's
   * build, so the one thing to do with it is take a copy.
   */
  primaryAction?: {
    label: string;
    icon: Lucide.LucideIcon;
    onClick: () => void;
    disabled?: boolean;
  };
  /** Extra overflow-menu entries for this page, before the destructive ones. */
  menuItems?: { label: string; icon: Lucide.LucideIcon; onClick: () => void }[];
  saveLabel?: string;
  saving?: boolean;
  saveDisabled?: boolean;
  saveTitle?: string;
  publishDisabled?: boolean;
  publishTitle?: string;
  /** True through the whole publish flow (the save before publishing, then
   *  the publish request itself). Publishing can take a while, so the button
   *  says it is working. */
  publishing?: boolean;

  banner?: ReactNode;

  versionRail: ReactNode;

  identity: ReactNode;
  steps: StepDef[];
  activeStep: StepId;
  onStepChange: (id: StepId) => void;

  /** Published-view two-column layout: basic info top-left, anchors bottom-left, prompt right. */
  publishedView?: {
    basicInfo: ReactNode;
    prompt: ReactNode;
    anchors: ReactNode;
  };
}

export function AgentBuilderShell({
  pageState,
  selectedVersion,
  breadcrumb,
  headVersion,
  versionList,
  lastEditedLabel,
  onEdit,
  onSaveDraft,
  onPublish,
  onAbandon,
  onDeleteVersion,
  onFork,
  onOpenInChat,
  canManage = true,
  showMenu = true,
  primaryAction,
  menuItems,
  saveLabel = "Save",
  saving = false,
  saveDisabled = false,
  saveTitle,
  publishDisabled = false,
  publishTitle,
  publishing = false,
  banner,
  versionRail,
  identity,
  steps,
  activeStep,
  onStepChange,
  publishedView,
}: AgentBuilderShellProps) {
  const { t } = useTranslation("common");
  const isPublishedView = pageState === "published-view";
  const active = steps.find((s) => s.id === activeStep) ?? steps[0];
  const libraryTitle = libraryPageCopy(breadcrumb.toolAgent).title;

  // ── Right-panel resize state ──────────────────────────────────────────────
  //
  // Width is initialized from a stable default (SSR-safe). The stored value is
  // applied in an effect so the server render is deterministic.
  const lsKey = isPublishedView ? LS_KEY_PUBLISHED : LS_KEY;
  const [rightWidth, setRightWidth] = useState<number>(RIGHT_PANEL_DEFAULT);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  /** Compute MAX from current container dimensions. */
  const computeMax = useCallback((): number => {
    const bodyWidth = bodyRef.current?.offsetWidth ?? 0;
    if (bodyWidth === 0) return RIGHT_PANEL_DEFAULT;
    const halfScreen = bodyWidth * 0.5;
    const centerGuard = bodyWidth - CENTER_MIN - SEPARATOR_WIDTH;
    return Math.max(RIGHT_PANEL_MIN, Math.min(halfScreen, centerGuard));
  }, []);

  /** Clamp a width value to [MIN, MAX]. */
  const clamp = useCallback(
    (w: number): number => {
      return Math.max(RIGHT_PANEL_MIN, Math.min(w, computeMax()));
    },
    [computeMax],
  );

  // On mount: restore from localStorage (clamped), or default to 50/50 for published view.
  useEffect(() => {
    const stored = readStoredWidth(lsKey);
    if (stored != null) {
      setRightWidth((prev) => {
        const clamped = clamp(stored);
        return clamped !== prev ? clamped : prev;
      });
    } else if (isPublishedView) {
      const bodyWidth = bodyRef.current?.offsetWidth ?? 0;
      if (bodyWidth > 0) {
        setRightWidth(clamp(Math.floor((bodyWidth - SEPARATOR_WIDTH) / 2)));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally runs once on mount

  // Re-clamp when the rail opens/closes or the window resizes.
  useEffect(() => {
    const reClamp = () => {
      setRightWidth((prev) => {
        const next = clamp(prev);
        if (next !== prev) writeStoredWidth(lsKey, next);
        return next;
      });
    };
    // Run once immediately (rail change), then wire resize.
    reClamp();
    window.addEventListener("resize", reClamp, { passive: true });
    return () => window.removeEventListener("resize", reClamp);
  }, [clamp, lsKey]);

  // ── Drag handle pointer events ─────────────────────────────────────────────

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = { startX: e.clientX, startWidth: rightWidth };
      setIsDragging(true);
    },
    [rightWidth],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current) return;
      const dx = dragRef.current.startX - e.clientX;
      setRightWidth(clamp(dragRef.current.startWidth + dx));
    },
    [clamp],
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragRef.current) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const dx = dragRef.current.startX - e.clientX;
      const next = clamp(dragRef.current.startWidth + dx);
      setRightWidth(next);
      writeStoredWidth(lsKey, next);
      dragRef.current = null;
      setIsDragging(false);
    },
    [clamp, lsKey],
  );

  useEffect(() => {
    if (!isDragging) return;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };
  }, [isDragging]);

  // ── Double-click snap ──────────────────────────────────────────────────────

  const handleDoubleClick = useCallback(() => {
    const max = computeMax();
    const midpoint = (RIGHT_PANEL_MIN + max) / 2;
    const next = rightWidth < midpoint ? max : RIGHT_PANEL_MIN;
    setRightWidth(next);
    writeStoredWidth(lsKey, next);
  }, [computeMax, rightWidth, lsKey]);

  // ── Keyboard nudge ─────────────────────────────────────────────────────────

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setRightWidth((prev) => {
          const next = clamp(prev + NUDGE_PX);
          writeStoredWidth(lsKey, next);
          return next;
        });
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setRightWidth((prev) => {
          const next = clamp(prev - NUDGE_PX);
          writeStoredWidth(lsKey, next);
          return next;
        });
      }
    },
    [clamp, lsKey],
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[4px] self-stretch overflow-hidden rounded-[12px]">
      {/* ── Header ── */}
      <PageHeader
        className="relative z-40"
        banner={banner}
        leading={
          <>
          <h1 className="min-w-0 truncate text-paragraph font-normal leading-[1.5] text-[var(--text-primary)]">
            <span className="inline-flex items-center gap-2 rounded-[10px] border border-solid border-[var(--border-default)] px-3 py-1">
              <Link
                to={agentLibraryHref(breadcrumb.toolAgent)}
                className="text-[var(--text-muted)] underline-offset-2 transition-colors duration-base ease-standard hover:text-[var(--text-primary)] hover:underline focus:outline-none focus-visible:text-[var(--text-primary)] focus-visible:underline"
              >
                {t(libraryTitle.key, libraryTitle.fallback)}
              </Link>
              <span className="text-[var(--text-primary)]" aria-hidden>
                /
              </span>
              <Tooltip label={breadcrumb.agentName}>
                <span className="min-w-0 max-w-[min(100%,200px)] truncate text-[var(--text-primary)]">
                  {breadcrumb.agentName}
                </span>
              </Tooltip>
            </span>
          </h1>

          {(selectedVersion ?? headVersion) != null ? (
            versionList ? (
              <VersionPopover
                {...versionList}
                trigger={
                  <button
                    type="button"
                    aria-label={t("publishIdentity.badgeLabel", "Version {{label}}, show all versions", {
                      label: selectedVersion ?? headVersion,
                    })}
                    className={`hidden shrink-0 cursor-pointer items-center rounded-md shadow-elevation-0 px-[8px] py-[4px] text-small font-medium leading-none sm:inline-flex focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] data-[state=open]:shadow-[0_0_0_2.5px_color-mix(in_srgb,var(--accent-blue)_22%,transparent)] ${
                  selectedVersion != null
                    ? "bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
                    : "bg-[var(--accent-green-tint)] text-[var(--accent-dark-green)]"
                }`}
                  >
                    {selectedVersion ?? headVersion}
                  </button>
                }
              />
            ) : (
              <Tooltip
                label={
                  selectedVersion != null
                    ? t("agent.viewingEarlierVersion", "Viewing an earlier version")
                    : t("agent.currentVersion", "Current version")
                }
              >
                <span
                  className={`hidden shrink-0 items-center rounded-md shadow-elevation-0 px-[8px] py-[4px] text-small font-medium leading-none sm:inline-flex ${
                    selectedVersion != null
                      ? "bg-[var(--bg-tertiary)] text-[var(--text-secondary)]"
                      : "bg-[var(--accent-green-tint)] text-[var(--accent-dark-green)]"
                  }`}
                >
                  {selectedVersion ?? headVersion}
                </span>
              </Tooltip>
            )
          ) : null}

          {isPublishedView ? (
            <span className="hidden shrink-0 items-center gap-1.5 text-small font-medium text-[var(--text-muted)] sm:inline-flex">
              <Lucide.Lock className="size-3.5 text-[var(--text-disabled)]" strokeWidth={2} aria-hidden />
              {t("agent.published", "Published")}
            </span>
          ) : null}

          <p className="hidden min-w-0 shrink text-small font-medium leading-[1.4] sm:block">
            <span className="text-[var(--text-muted)]">{t("agent.lastEdited", "Last edited:")}{" "}</span>
            <span className="text-[var(--text-muted)]">{lastEditedLabel}</span>
          </p>
          </>
        }
        trailing={
          <div data-tour="agent-builder-actions" className="relative flex items-center gap-2">
          {showMenu ? (
            <OverflowMenu
              pageState={pageState}
              canManage={canManage}
              onFork={onFork}
              onAbandon={onAbandon ?? (() => {})}
              onDeleteVersion={onDeleteVersion ?? (() => {})}
              extraItems={menuItems}
            />
          ) : null}

          {isPublishedView ? (
            <>
              {onSaveDraft ? (
                <Button
                  variant="outline"
                  size="md"
                  onClick={onSaveDraft}
                  disabled={saveDisabled || saving}
                  className="rounded-[10px] border-[var(--border-subtle)] px-3 transition-[color,background-color,border-color,transform] ease-standard active:scale-[0.98] disabled:hover:bg-[var(--bg-primary)] disabled:active:scale-100"
                >
                  {saving ? t("common.saving", "Saving…") : t("common.save", "Save")}
                </Button>
              ) : null}
              {onOpenInChat ? (
                <Button
                  variant="outline"
                  size="md"
                  onClick={onOpenInChat}
                  leftIcon={<Lucide.MessageSquare className="size-4" strokeWidth={2} aria-hidden />}
                  className="gap-1.5 rounded-[10px] border-[var(--border-subtle)] px-3 transition-[color,background-color,border-color,transform] ease-standard active:scale-[0.98]"
                >
                  {t("agent.openInChat", "Open in chat")}
                </Button>
              ) : null}
              <Button
                variant="primary"
                size="md"
                onClick={primaryAction ? primaryAction.onClick : onEdit}
                disabled={primaryAction?.disabled}
                leftIcon={
                  primaryAction ? (
                    <primaryAction.icon className="size-4" strokeWidth={2} aria-hidden />
                  ) : (
                    <Lucide.Pencil className="size-4" strokeWidth={2} aria-hidden />
                  )
                }
                className="gap-1.5 rounded-[10px] px-3 transition-[opacity,transform] ease-standard hover:bg-[var(--text-primary)] hover:opacity-95 active:scale-[0.98]"
              >
                {primaryAction ? primaryAction.label : t("common.edit", "Edit")}
              </Button>
            </>
          ) : (
            <>
              <Tooltip label={saveTitle}>
                <Button
                  variant="outline"
                  size="md"
                  onClick={onSaveDraft}
                  disabled={saveDisabled || saving}
                  className="rounded-[10px] border-[var(--border-subtle)] px-3 transition-[color,background-color,border-color,transform] ease-standard active:scale-[0.98] disabled:hover:bg-[var(--bg-primary)] disabled:active:scale-100"
                >
                  {saving ? t("common.saving", "Saving…") : saveLabel}
                </Button>
              </Tooltip>
              {canManage ? (
                <Tooltip label={publishTitle}>
                  <Button
                    variant="primary"
                    size="md"
                    onClick={onPublish}
                    disabled={publishDisabled || publishing}
                    className="rounded-[10px] px-3 transition-[background-color,transform] ease-standard active:scale-[0.98] disabled:active:scale-100"
                  >
                    {publishing ? t("agent.publishing", "Publishing…") : t("agent.publish", "Publish")}
                  </Button>
                </Tooltip>
              ) : null}
            </>
          )}
          </div>
        }
      />

      {/* ── Body: 3 columns ── */}
      {/*
       * `select-none` during drag prevents text selection across the whole body.
       * It is applied via a data attribute so it's only active while dragging,
       * avoiding any impact on normal pointer interactions.
       */}
      <div
        ref={bodyRef}
        className="relative z-0 flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]"
      >
        {isPublishedView && publishedView ? (
          /* ── Published-view: basic info + anchors (left) | prompt (right) ── */
          <section className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {/* Top-left: basic info */}
            <div className="shrink-0 border-b border-solid border-[var(--border-subtle)]">
              {publishedView.basicInfo}
            </div>
            {/* Bottom-left: anchors (scrollable) */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {publishedView.anchors}
            </div>
          </section>
        ) : (
          /* ── Draft editor: step-based layout ── */
          <section className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <div className="relative z-10 shrink-0 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] pb-1 pt-3">
              {identity}
              <div data-tour="agent-builder-steps" className="px-4 pb-3 pt-1">
                <AgentStepNav steps={steps} activeStep={activeStep} onStepChange={onStepChange} />
              </div>
            </div>
            <div className="relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              {active?.center}
            </div>
            {active?.composer ? (
              <>
                <div className="pointer-events-none h-28 shrink-0" aria-hidden />
                <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center px-4">
                  <div className="pointer-events-auto w-full max-w-[680px]">
                    {active.composer}
                  </div>
                </div>
              </>
            ) : null}
          </section>
        )}

        <Tooltip label={t("agent.dragToResize", "Drag to resize panels")} side="left">
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={t("agent.resizePanels", "Resize panels")}
            aria-valuemin={RIGHT_PANEL_MIN}
            aria-valuemax={computeMax()}
            aria-valuenow={rightWidth}
            tabIndex={0}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            onKeyDown={handleKeyDown}
            className={[
              "group relative z-10 flex shrink-0 cursor-col-resize touch-none select-none items-stretch justify-center",
              "w-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-orange)] focus-visible:ring-inset",
              "before:absolute before:inset-y-0 before:-left-2 before:-right-2 before:content-['']",
              isDragging ? "bg-[var(--bg-tertiary)]/60" : "hover:bg-[var(--bg-tertiary)]/40",
            ].join(" ")}
          >
            <div
              className={[
                "my-0 w-px self-stretch rounded-full",
                "transition-[width,background-color] duration-base ease-standard motion-reduce:transition-none",
                isDragging
                  ? "w-0.5 bg-[var(--accent-orange)]"
                  : "bg-[var(--border-subtle)] group-hover:w-0.5 group-hover:bg-[var(--border-default)] group-focus-visible:w-0.5 group-focus-visible:bg-[var(--border-default)]",
              ].join(" ")}
              aria-hidden
            />
            <div
              className={[
                "pointer-events-none absolute top-1/2 flex -translate-y-1/2 flex-col gap-1 rounded-full px-0.5 py-2",
                isDragging ? "opacity-100" : "opacity-0 transition-opacity duration-base group-hover:opacity-100",
              ].join(" ")}
              aria-hidden
            >
              <span className="size-1 rounded-full bg-[var(--text-disabled)]" />
              <span className="size-1 rounded-full bg-[var(--text-disabled)]" />
              <span className="size-1 rounded-full bg-[var(--text-disabled)]" />
            </div>
          </div>
        </Tooltip>

        <aside
          className="flex min-h-0 shrink-0 flex-col overflow-hidden"
          style={{ width: rightWidth }}
        >
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {isPublishedView && publishedView ? publishedView.prompt : active?.rightPanel}
          </div>

          {versionRail ? (
            <div className="shrink-0 border-t border-solid border-[var(--border-subtle)]">
              {versionRail}
            </div>
          ) : null}

        </aside>
      </div>

      <span className="sr-only" aria-live="polite">
        {publishing ? t("agent.publishing", "Publishing") : saving ? t("common.saving") : ""}
      </span>
    </div>
  );
}
