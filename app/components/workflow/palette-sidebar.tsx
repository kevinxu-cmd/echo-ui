/**
 * Editor palette sidebar (workflow UI v2 §3) — the single way to add nodes to
 * the canvas. Three sections: Nodes (Trigger / Checkpoint), My Agents (latest
 * version of each agent, or with `workflow-agent-panel-menu` on, every version
 * folded under its agent: see `palette-my-agents.tsx`), Connected Agents
 * (seeded examples), under one
 * search that filters all three and hides sections with no match. Rendered by
 * `<WorkflowCanvas />` only, so it never appears on the published read-only view.
 *
 * Adding works two ways, both mapped to the same canvas creation callbacks:
 * - Click (or Enter) — adds at the visible canvas center (a11y fallback, v1 parity).
 * - Pointer drag — ghost node follows the cursor; pointerup over the canvas
 *   creates the node at that point (`onDropItem` converts screen → world via
 *   `canvas-coords.ts`); pointerup anywhere else cancels.
 *
 * POSITIONING. Like the right-hand editor drawer, this is an overlay
 * (`absolute inset-y-0 left-0`) rather than a flex column that takes width from
 * the canvas: were it in flow, opening or closing it would move the viewport's
 * left edge and the entire graph would jump sideways with it. Floating leaves
 * the camera untouched; the canvas instead treats the drawer's width as a left
 * occlusion so fit/centre never park a node underneath it.
 *
 * RESIZABLE (behind `workflow-agent-panel-menu`). The right edge drags the
 * drawer between 200px and 400px, capped at half its containing block; the
 * width is the reader's, saved in `~/lib/panel-layout-store` so the server
 * renders it and the canvas's first fit already knows the occlusion. Collapse
 * stays the header chevron: a fully hidden drawer has no edge left to drag.
 *
 * ALWAYS MOUNTED. Collapsing slides the drawer out instead of unmounting, so
 * the transform transitions in both directions with no mount-through-exit
 * machinery. Collapsed it is clipped by the canvas wrapper's `overflow-hidden`
 * and made `inert` so it leaves the tab order; the expand affordance lives in
 * the canvas toolbar column.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import {
  ChevronDown,
  ChevronsLeft,
  Download,
  FileUp,
  FolderDown,
  GitBranch,
  Upload,
  UserCheck,
  Zap,
} from "lucide-react";
import {
  filterAgentFamilies,
  filterPaletteItems,
  groupAgentVersions,
  isToolAgentBundle,
  toolAgentIconSlug,
  toolAgentKeywords,
  toolAgentTooltip,
  type PaletteDragPayload,
} from "~/components/workflow/palette-model";
import {
  MyAgentsList,
  PALETTE_HINT_CLASS,
  PALETTE_ITEM_CLASS,
  PaletteIconTile,
  useHiddenPaletteAgents,
  type PaletteAgentOption,
  type PaletteItem,
} from "~/components/workflow/palette-my-agents";
import { ProviderIcon } from "~/components/icons/provider-icon";
import { OverlayScrollArea } from "~/components/ui/atoms/overlay-scroll-area";
import { ResizeHandle } from "~/components/ui/molecules/resize-handle";
import { PALETTE_DEFAULT_WIDTH_PX, PALETTE_MAX_WIDTH_PX, PALETTE_MIN_WIDTH_PX } from "~/lib/panel-layout";
import { setPaletteWidth, usePaletteWidth } from "~/lib/panel-layout-store";
import { WORKFLOW_DRAWER_ELEVATION_CLASS } from "~/components/workflow/drawer-chrome";
import type { ToolAgent } from "~/lib/workflows.mappers";
import { useTranslation } from "react-i18next";
import { cn } from "~/utils/cn";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { Tooltip } from "~/components/ui/molecules/tooltip";

type GhostState = { x: number; y: number; item: PaletteItem };

/** Fallback width for hosts measuring the drawer before layout. */
export const WORKFLOW_PALETTE_WIDTH_PX = PALETTE_DEFAULT_WIDTH_PX;

/** Breathing room between the drawer and the canvas content it occludes. */
export const WORKFLOW_PALETTE_GUTTER_PX = 4;

function PaletteItemChip({ label }: { label: string }) {
  return (
    <span
      className="shrink-0 rounded-[6px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-tertiary)] px-1.5 py-px text-caption font-medium leading-[14px] text-[var(--text-muted)]"
    >
      {label}
    </span>
  );
}

function PaletteSection({
  title,
  searching,
  hidden,
  children,
}: {
  title: string;
  /** While searching every match shows: the section is open and its fold is
   *  locked, so the user's fold comes back untouched when the search clears. */
  searching?: boolean;
  /** Hidden, not unmounted, so the fold state survives a search with no matches here. */
  hidden?: boolean;
  children: ReactNode;
}) {
  const [userOpen, setOpen] = useState(true);
  const open = userOpen || !!searching;
  return (
    <section
      className={cn(
        "shrink-0 flex-col gap-1 border-b border-solid border-[var(--color-border-subtle)] px-2.5 pb-3 pt-2.5",
        hidden ? "hidden" : "flex",
      )}
    >
      <button
        type="button"
        disabled={searching}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-[8px] px-1.5 py-1 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <span
          className="text-small font-medium leading-[1.25] text-[var(--text-muted)]"
        >
          {title}
        </span>
        <ChevronDown
          className={`size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-base ease-out ${open ? "" : "-rotate-90"}`}
          strokeWidth={2}
          aria-hidden
        />
      </button>
      {open ? <div className="flex flex-col gap-0.5">{children}</div> : null}
    </section>
  );
}

export function WorkflowPaletteSidebar({
  agents,
  canvasAgentIds,
  agentMenu = false,
  toolAgents,
  hasTrigger,
  onAddAtCenter,
  onDropItem,
  collapsed,
  onCollapsedChange,
  asideRef,
}: {
  /** My Agents section — same resolved options the inspector agent picker uses. */
  agents: PaletteAgentOption[];
  /** `agentId` of each agent node on the canvas (On canvas chips, the Delete warning). */
  canvasAgentIds: readonly (string | undefined)[];
  /** `workflow-agent-panel-menu`: fold versions under one row, add the row menu, and let the right edge resize the drawer. */
  agentMenu?: boolean;
  /** Tool agent templates — seeded examples from the editor loader. */
  toolAgents: ToolAgent[];
  /** Exactly-one rule: the Trigger item is disabled once the canvas has a trigger node. */
  hasTrigger: boolean;
  /** Click / Enter fallback — create the node at the viewport center. */
  onAddAtCenter: (payload: PaletteDragPayload) => void;
  /**
   * Pointer drop — create the node at the given client point when it is over
   * the canvas viewport. Returns false when the point is outside (drop cancelled).
   */
  onDropItem: (payload: PaletteDragPayload, clientX: number, clientY: number) => boolean;
  /** Drawer state is host-owned: collapsed slides the drawer out — the canvas
   *  toolbar shows the expand button merged with the zoom cluster. */
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Lets the canvas measure the drawer to offset its camera by the width this
   *  overlay occludes (see `leftOcclusionPx` handling in `canvas.tsx`). */
  asideRef?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation("common");
  const [query, setQuery] = useState("");
  const [ghost, setGhost] = useState<GhostState | null>(null);
  const { hidden, hide, unhide } = useHiddenPaletteAgents();
  const savedWidth = usePaletteWidth();
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const width = agentMenu ? (dragWidth ?? savedWidth) : PALETTE_DEFAULT_WIDTH_PX;
  // The default is stored as "never resized", so the drawer goes on tracking it.
  const saveWidth = (next: number) => setPaletteWidth(next === PALETTE_DEFAULT_WIDTH_PX ? null : next);
  const suppressClickRef = useRef(false);
  const dragCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => () => dragCleanupRef.current?.(), []);

  const onItemPointerDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, item: PaletteItem) => {
      if (item.disabled || e.button !== 0) return;
      dragCleanupRef.current?.();
      const start = { x: e.clientX, y: e.clientY };
      let dragging = false;

      const cleanup = () => {
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onUp);
        document.removeEventListener("pointercancel", onCancel);
        document.removeEventListener("keydown", onKey);
        dragCleanupRef.current = null;
        setGhost(null);
      };
      const onMove = (ev: PointerEvent) => {
        if (!dragging && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) {
          dragging = true;
        }
        if (dragging) setGhost({ x: ev.clientX, y: ev.clientY, item });
      };
      const onUp = (ev: PointerEvent) => {
        cleanup();
        if (!dragging) return; // plain click — the button's onClick adds at center
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
        onDropItem(item.payload, ev.clientX, ev.clientY);
      };
      const onCancel = () => cleanup();
      // Escape cancels the drag (parity with the canvas wire-drag). The pointer is
      // still down, so hold the click suppression until the eventual pointerup's
      // trailing click has passed — otherwise releasing over the item adds at center.
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape") return;
        const wasDragging = dragging;
        cleanup();
        if (!wasDragging) return;
        suppressClickRef.current = true;
        document.addEventListener(
          "pointerup",
          () => {
            window.setTimeout(() => {
              suppressClickRef.current = false;
            }, 0);
          },
          { once: true },
        );
      };

      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp);
      document.addEventListener("pointercancel", onCancel);
      document.addEventListener("keydown", onKey);
      dragCleanupRef.current = cleanup;
    },
    [onDropItem],
  );

  const onItemClick = useCallback(
    (item: PaletteItem) => {
      if (item.disabled || suppressClickRef.current) return;
      onAddAtCenter(item.payload);
    },
    [onAddAtCenter],
  );

  const nodeItems: PaletteItem[] = [
    {
      key: "node-trigger",
      label: t("workflow.palette.trigger", "Trigger"),
      Icon: Zap,
      payload: { kind: "trigger" },
      // Only Schedule and Webhook can actually start a run: the engine's
      // validator disables `event` and `file_upload`, and `api` is legacy.
      description: t("workflow.palette.triggerDesc", "Schedule, Webhook, or File Upload"),
      disabled: hasTrigger,
      disabledReason: t("workflow.palette.triggerDisabled", "This workflow already has a trigger node."),
    },
    {
      key: "node-human",
      label: t("workflow.palette.checkpoint", "Checkpoint"),
      Icon: UserCheck,
      payload: { kind: "human" },
      description: t("workflow.palette.checkpointDesc", "Pause the run for a decision"),
    },
    {
      key: "node-condition",
      label: t("workflow.palette.condition", "Condition"),
      Icon: GitBranch,
      payload: { kind: "condition" },
      description: t("workflow.palette.conditionDesc", "An agent decides which next steps run"),
    },
    {
      key: "node-file-upload",
      label: t("workflow.palette.fileUpload", "Upload file"),
      Icon: Upload,
      payload: { kind: "file_upload" },
      description: t("workflow.palette.fileUploadDesc", "Pause and wait for a file"),
    },
    {
      key: "node-file-download",
      label: t("workflow.palette.fileDownload", "Download file"),
      Icon: Download,
      payload: { kind: "file_upload", download: true },
      description: t("workflow.palette.fileDownloadDesc", "Ask where to save a file"),
    },
    {
      key: "node-file-upload-preset",
      label: t("workflow.palette.fileUploadPreset", "Upload from source"),
      Icon: FileUp,
      payload: { kind: "file_upload", preset: true },
      description: t("workflow.palette.fileUploadPresetDesc", "Read a chosen file on every run"),
    },
    {
      key: "node-file-download-preset",
      label: t("workflow.palette.fileDownloadPreset", "Download to destination"),
      Icon: FolderDown,
      payload: { kind: "file_upload", download: true, preset: true },
      description: t("workflow.palette.fileDownloadPresetDesc", "Save to a chosen folder on every run"),
    },
  ];

  const agentItem = (a: PaletteAgentOption): PaletteItem => ({
    key: `agent-${a.id ?? a.label}`,
    label: a.label,
    Icon: a.Icon,
    iconColor: a.iconColor,
    payload: {
      kind: "agent",
      agentId: a.id,
      label: a.label,
      ...(a.systemPrompt?.trim() ? { systemPrompt: a.systemPrompt.trim() } : {}),
      // Library personas: system prompt is inspector placeholder only — do not prefill.
    },
    description: a.description,
    title: a.description,
  });
  const agentFamilies = groupAgentVersions(agents);
  const agentItems = agentFamilies.map((family) => agentItem(family.versions[0]));

  const integrationItems: PaletteItem[] = toolAgents.map((ta) => ({
    key: `integration-${ta.id}`,
    label: ta.name,
    providerIconSlug: toolAgentIconSlug(ta),
    payload: {
      kind: "agent",
      agentId: ta.id,
      label: ta.name,
    },
    title: toolAgentTooltip(ta),
    keywords: toolAgentKeywords(ta),
    bundle: isToolAgentBundle(ta),
  }));

  const searching = query.trim().length > 0;
  const visibleNodes = filterPaletteItems(nodeItems, query);
  const visibleAgents = filterPaletteItems(agentItems, query);
  const agentMatches = filterAgentFamilies(agentFamilies, query);
  const shownAgentMatches = agentMatches.filter((m) => !hidden.includes(m.family.key));
  const hiddenAgentMatches = agentMatches.filter((m) => hidden.includes(m.family.key));
  const agentsMatch = agentMenu ? agentMatches.length > 0 : visibleAgents.length > 0;
  const visibleIntegrations = filterPaletteItems(integrationItems, query);
  const nothingMatches =
    searching && visibleNodes.length + visibleIntegrations.length === 0 && !agentsMatch;

  const renderItem = (item: PaletteItem) => (
    <Tooltip key={item.key} label={item.disabled ? item.disabledReason : item.title}>
      <button
        type="button"
        disabled={item.disabled}
        aria-label={t("workflow.palette.addItemToCanvas", "Add {{label}} to the canvas", { label: item.label })}
        onPointerDown={(e) => onItemPointerDown(e, item)}
        onClick={() => onItemClick(item)}
        className={`${PALETTE_ITEM_CLASS} ${item.disabled ? "cursor-not-allowed opacity-50" : "cursor-grab"}`}
      >
        <PaletteIconTile item={item} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className="truncate text-small font-medium leading-[1.35] text-[var(--text-primary)]"
          >
            {item.label}
          </span>
          {item.description ? (
            <span
              className="truncate text-small font-medium leading-[1.25] text-[var(--text-muted)]"
            >
              {item.description}
            </span>
          ) : null}
        </span>
        {item.bundle ? <PaletteItemChip label={t("workflow.palette.bundle", "Bundle")} /> : null}
      </button>
    </Tooltip>
  );

  return (
    <aside
      ref={asideRef}
      // Half the containing block, so a wide palette and the right-hand drawer never meet on a narrow window.
      style={{ width: `min(${width}px, 50%)` }}
      className={cn(
        // z-40 clears the canvas chrome (toolbar z-10, dock z-20, minimap z-30)
        // and matches the right-hand drawer, so on a narrow window the two
        // overlays cover the same chrome rather than fighting over it.
        // Mirrors the right-hand drawer exactly: no border utility, because the
        // elevation carries its own 0.5px hairline - inset, so the edges that
        // mount flush against the content wrapper keep it instead of having it
        // clipped away (see `drawer-chrome.ts`).
        "absolute inset-y-0 left-0 z-40 flex min-h-0 flex-col overflow-hidden rounded-[12px] bg-[var(--bg-primary)]",
        WORKFLOW_DRAWER_ELEVATION_CLASS,
        // Fades as it slides. Off-screen is not enough on its own: the canvas
        // wrappers deliberately do not clip, so a collapsed drawer parked just
        // past the edge still paints its ring (0.5px outside the box) and its
        // shadow (~8px of spread) back onto the canvas. Opacity takes both.
        "transition-[translate,opacity] ease-out motion-reduce:transition-none",
        collapsed
          ? "pointer-events-none -translate-x-full opacity-0 duration-base"
          : "translate-x-0 opacity-100 duration-slow",
      )}
      aria-label={t("workflow.palette.ariaLabel", "Workflow palette")}
      data-tour={collapsed ? undefined : "workflow-palette"}
      aria-hidden={collapsed}
      inert={collapsed || undefined}
    >
      {agentMenu ? (
        <ResizeHandle
          edge="right"
          width={width}
          min={PALETTE_MIN_WIDTH_PX}
          max={PALETTE_MAX_WIDTH_PX}
          label={t("workflow.palette.resize", "Resize palette")}
          tooltip={t("workflow.panel.dragToResize", "Drag to resize, or double-click to toggle the width")}
          onResize={setDragWidth}
          onResizeEnd={(next) => {
            if (next != null) saveWidth(next);
            setDragWidth(null);
          }}
          // Snaps between the shipped width and the widest, like the right-hand drawer.
          onDoubleClick={() =>
            saveWidth(
              width < (PALETTE_DEFAULT_WIDTH_PX + PALETTE_MAX_WIDTH_PX) / 2 ? PALETTE_MAX_WIDTH_PX : PALETTE_DEFAULT_WIDTH_PX,
            )
          }
          // Starts below the header row, whose collapse button sits 6px from this edge.
          className="top-9"
        />
      ) : null}
      <div className="flex h-9 min-h-9 shrink-0 items-center justify-between border-b border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] pr-1.5 pl-3 shadow-bevel-strong">
        <p
          className="text-small font-semibold leading-[1.35] text-[var(--text-primary)]"
        >
          {t("workflow.palette.addToCanvas", "Add to canvas")}
        </p>
        <button
          type="button"
          onClick={() => onCollapsedChange(true)}
          aria-label={t("workflow.palette.collapse", "Collapse palette")}
          className="flex size-7 shrink-0 items-center justify-center rounded-[10px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <ChevronsLeft className="size-4" strokeWidth={2} aria-hidden />
        </button>
      </div>

      <div className="shrink-0 px-2.5 pt-2.5 pb-1">
        <SearchInput
          size="sm"
          // sm leaves focus to a surrounding popover; the palette is a panel, so it draws the ring itself.
          className="focus-within:shadow-[var(--shadow-focus)]"
          value={query}
          onValueChange={setQuery}
          placeholder={t("workflow.palette.search", "Search")}
          aria-label={t("workflow.palette.searchAria", "Search nodes and agents")}
        />
      </div>

      <OverlayScrollArea fade viewportClassName="flex flex-col">
        {nothingMatches ? (
          <p className="px-4 pt-3 text-small font-medium leading-[1.35] text-[var(--text-muted)]">
            {t("workflow.palette.noMatches", "Nothing matches your search.")}
          </p>
        ) : null}

        <PaletteSection
          title={t("workflow.palette.nodes", "Nodes")}
          searching={searching}
          hidden={visibleNodes.length === 0}
        >
          {visibleNodes.map(renderItem)}
        </PaletteSection>

        <PaletteSection
          title={t("workflow.palette.myAgents", "My Agents")}
          searching={searching}
          hidden={searching && !agentsMatch}
        >
          {agentMenu ? (
            <MyAgentsList
              matches={shownAgentMatches}
              hiddenMatches={hiddenAgentMatches}
              searching={searching}
              canvasAgentIds={canvasAgentIds}
              toItem={agentItem}
              onItemPointerDown={onItemPointerDown}
              onItemClick={onItemClick}
              onAdd={onAddAtCenter}
              onHide={hide}
              onUnhide={unhide}
            />
          ) : visibleAgents.length === 0 ? (
            <p className={PALETTE_HINT_CLASS}>{t("workflow.palette.noAgentsYet", "No agents in your library yet.")}</p>
          ) : (
            visibleAgents.map(renderItem)
          )}
        </PaletteSection>

        <PaletteSection
          title={t("workflow.toolAgentTemplates", "Connected Agents")}
          searching={searching}
          hidden={searching && visibleIntegrations.length === 0}
        >
          {visibleIntegrations.length === 0 ? (
            <p className={PALETTE_HINT_CLASS}>{t("workflow.palette.noToolAgents", "No connected agents available yet")}</p>
          ) : (
            visibleIntegrations.map(renderItem)
          )}
        </PaletteSection>
      </OverlayScrollArea>

      {ghost != null && typeof document !== "undefined"
        ? createPortal(
            <div
              aria-hidden
              className="pointer-events-none fixed z-[60] flex items-center gap-2 rounded-[10px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] px-2.5 py-1.5 opacity-90 shadow-elevation-2"
              style={{ left: ghost.x + 10, top: ghost.y + 10 }}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-secondary)] shadow-elevation-0">
                {ghost.item.providerIconSlug ? (
                  <ProviderIcon slug={ghost.item.providerIconSlug} size={14} className="shrink-0" />
                ) : ghost.item.Icon ? (
                  <ghost.item.Icon
                    className="size-3.5 text-[var(--text-secondary)]"
                    style={ghost.item.iconColor ? { color: ghost.item.iconColor } : undefined}
                    strokeWidth={2}
                    aria-hidden
                  />
                ) : null}
              </span>
              <span
                className="max-w-[180px] truncate text-small font-medium leading-[1.35] text-[var(--text-primary)]"
              >
                {ghost.item.label}
              </span>
              {ghost.item.bundle ? <PaletteItemChip label={t("workflow.palette.bundle", "Bundle")} /> : null}
            </div>,
            document.body,
          )
        : null}
    </aside>
  );
}
