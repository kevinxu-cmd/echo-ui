import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronsRight } from "lucide-react";

import { WORKFLOW_DRAWER_ELEVATION_CLASS } from "~/components/workflow/drawer-chrome";
import { clampPanelWidth, maxPanelWidth, PANEL_DEFAULT_WIDTH_PX, PANEL_MIN_WIDTH_PX } from "~/lib/panel-layout";
import { setPanelWidth, usePanelWidth } from "~/lib/panel-layout-store";
import { ResizeHandle } from "~/components/ui/molecules/resize-handle";
import { cn } from "~/utils/cn";
import { OverlayScrollArea } from "~/components/ui/atoms/overlay-scroll-area";

export type WorkflowInspectorDescriptor = {
  title: string;
  kindLabel: string;
  content: ReactNode;
};

/** Shared toggle-button chrome for the panel's collapse/expand affordance - also used by the
 *  route's own collapsed-state expand button so both sides of the toggle match. */
export const PANEL_TOGGLE_CLASS =
  "flex shrink-0 items-center justify-center rounded-[10px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-primary)] p-[9px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

/**
 * Marks the element a widened drawer must stop short of - the editor's
 * Canvas / Eval / Run switch. Looked up inside the drawer's containing block,
 * so a host without one simply gets the half-width cap.
 */
export const WORKFLOW_DRAWER_BOUNDARY_ATTR = "data-workflow-drawer-boundary";

/**
 * Single right-hand panel host for the workflow editor, rendered as an overlay
 * drawer. Body swaps between the workflow overview (no selection) and the
 * selected node's inspector.
 *
 * The panel says nothing about runs in progress. A run reports itself through
 * the app's toast stack instead (`~/components/workflow/run/run-toast-driver`),
 * which keeps reporting after you navigate away from the editor - something a
 * panel docked inside one screen could never do.
 *
 * POSITIONING. The drawer is `absolute inset-y-0 right-0`, so it needs a
 * declared containing block: the editor's content wrapper in
 * `api.workflow-editor.tsx` carries `relative` for exactly this reason, and it
 * spans the header column plus this drawer while excluding the app sidebar.
 * Nothing between that wrapper and either instance of this component may become
 * positioned, or the drawer will re-anchor to it.
 *
 * Overlaying rather than occupying width is what lets the drawer's 48px header
 * row land on the PageHeader's 48px card: when it opens, the page header empties
 * its `trailing` slot and re-renders those same actions here, and because the
 * two rows are pixel-aligned the actions read as standing still.
 *
 * `z-40` clears the canvas chrome (toolbar z-10, dock z-20, minimap z-30) and
 * the header's centered mode switch (z-10), and stays under z-50 so the app's
 * modals still cover the drawer.
 *
 * ALWAYS MOUNTED. Collapsing slides the drawer out rather than unmounting it,
 * because a permanently-mounted element needs no mount-through-exit machinery:
 * the transform transitions in both directions on its own, and `motion-reduce`
 * alone is enough for reduced motion. Closed, it is clipped by the wrapper's
 * `overflow-hidden` and made `inert` so it leaves the tab order.
 *
 * (This used to also be load-bearing for a live SSE subscription held by the
 * docked execution trace. That trace is gone, so only the reason above remains.)
 *
 * RESIZABLE. The left edge drags the drawer between 260px and half its containing
 * block, and never closer than 8px to the element marked with
 * `WORKFLOW_DRAWER_BOUNDARY_ATTR` (the mode switch it overlays the header of).
 * The width is the reader's, saved in `~/lib/panel-layout-store` and shared by
 * the canvas's and Run mode's instances so a mode flip keeps it.
 */
export function WorkflowEditorPanel({
  open,
  onCollapse,
  headerActions,
  title,
  inspector,
  onBackToOverview,
  overview,
  collapsible = true,
  asideRef,
}: {
  open: boolean;
  onCollapse: () => void;
  headerActions: ReactNode;
  title?: string;
  inspector: WorkflowInspectorDescriptor | null;
  onBackToOverview: () => void;
  overview: ReactNode;
  /** When false the collapse chevron is hidden and `onCollapse` is never
   *  called - for hosts with no reopen affordance in their header. */
  collapsible?: boolean;
  /** Lets the host measure the drawer to offset its camera by the width this
   *  overlay occludes (see `rightOcclusionPx` on the canvas views). */
  asideRef?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation("common");
  const savedWidth = usePanelWidth();
  const localRef = useRef<HTMLElement | null>(null);
  // `null` until measured (SSR, jsdom): the saved width then renders unclamped.
  const [maxWidth, setMaxWidth] = useState<number | null>(null);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const width = dragWidth ?? (maxWidth == null ? savedWidth : clampPanelWidth(savedWidth, maxWidth));
  // The default is stored as "never resized", so the drawer goes on tracking it.
  const save = (next: number) => setPanelWidth(next === PANEL_DEFAULT_WIDTH_PX ? null : next);

  useEffect(() => {
    const container = localRef.current?.offsetParent;
    if (!(container instanceof HTMLElement) || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const boundary = container.querySelector(`[${WORKFLOW_DRAWER_BOUNDARY_ATTR}]`);
      setMaxWidth(maxPanelWidth(container.getBoundingClientRect(), boundary?.getBoundingClientRect() ?? null));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <aside
      ref={(el) => {
        localRef.current = el;
        if (asideRef) asideRef.current = el;
      }}
      // The half-container cap is restated in CSS so the server-rendered width
      // already honours it; the mode-switch cap needs a measurement, so only the
      // client can apply that one.
      style={{ width: `min(clamp(${PANEL_MIN_WIDTH_PX}px, 50%, ${width}px), calc(100vw - 120px))` }}
      className={cn(
        // No border utility: the elevation carries its own 0.5px hairline, and
        // it is inset so the top / right / bottom edges - which mount flush
        // against the content wrapper's clip - keep it rather than having it
        // shaved off outside the boundary (see `drawer-chrome.ts`).
        "absolute inset-y-0 right-0 z-40 flex flex-col overflow-hidden rounded-[12px] bg-[var(--bg-primary)]",
        WORKFLOW_DRAWER_ELEVATION_CLASS,
        // Fades as it slides — see the matching note in `palette-sidebar.tsx`:
        // parked off-screen, the ring and shadow still paint back over the
        // canvas, because the canvas wrappers deliberately do not clip.
        "transition-[translate,opacity] ease-out motion-reduce:transition-none",
        open
          ? "translate-x-0 opacity-100 duration-slow"
          : "pointer-events-none translate-x-full opacity-0 duration-base",
      )}
      aria-label={t("workflow.panel.ariaLabel", "Workflow panel")}
      aria-hidden={!open}
      inert={!open || undefined}
    >
      <ResizeHandle
        edge="left"
        width={width}
        min={PANEL_MIN_WIDTH_PX}
        max={maxWidth}
        label={t("workflow.panel.resize", "Resize workflow panel")}
        tooltip={t("workflow.panel.dragToResize", "Drag to resize, or double-click to toggle the width")}
        onResize={setDragWidth}
        onResizeEnd={(next) => {
          if (next != null) save(next);
          setDragWidth(null);
        }}
        // Snaps between the shipped width and the widest, like the agent builder's splitter.
        onDoubleClick={() => {
          if (maxWidth == null) return;
          save(width < (PANEL_DEFAULT_WIDTH_PX + maxWidth) / 2 ? maxWidth : PANEL_DEFAULT_WIDTH_PX);
        }}
      />
      <div className="flex h-12 min-h-12 shrink-0 items-center justify-between gap-2 border-b border-solid border-[var(--color-border-subtle)] bg-[var(--bg-secondary)] px-3 shadow-bevel-strong">
        {collapsible ? (
          <button
            type="button"
            onClick={onCollapse}
            aria-label={t("workflow.panel.collapse", "Collapse workflow panel")}
            aria-expanded
            className={PANEL_TOGGLE_CLASS}
          >
            <ChevronsRight className="size-4" strokeWidth={2} aria-hidden />
          </button>
        ) : null}
        {title != null ? (
          <p className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]">
            {title}
          </p>
        ) : null}
        <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2">{headerActions}</div>
      </div>

      {inspector != null ? (
        <button
          type="button"
          onClick={onBackToOverview}
          className="flex w-full shrink-0 items-center gap-1.5 border-b border-solid border-[var(--color-border-subtle)] px-4 py-2 text-left transition-colors hover:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <ChevronLeft className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
            {t("workflow.panel.workflowOverview", "Workflow overview")}
          </span>
          <span className="min-w-0 flex-1 truncate text-right text-[11px] font-medium text-[var(--text-secondary)]">
            {inspector.kindLabel} · {inspector.title}
          </span>
        </button>
      ) : null}

      {inspector != null ? (
        <div key="inspector" className="motion-safe:animate-panel-swap flex min-h-0 flex-1 flex-col overflow-hidden">
          {inspector.content}
        </div>
      ) : (
        <OverlayScrollArea key="overview" fade className="motion-safe:animate-panel-swap" viewportClassName="flex flex-col">
          {overview}
        </OverlayScrollArea>
      )}
    </aside>
  );
}
