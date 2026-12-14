/**
 * The workflow spine: a file-tree-shaped stage index over the graph.
 *
 * Reads as a file tree on purpose. Run tabs are already "Cursor-style file tabs
 * for open runs" (`run/run-tabs-strip.tsx`), which makes the spine the tree next
 * to them: concurrent branches are folders, nodes are files, and the row a
 * person clicks is the same node id the map, waterfall, and inspector key off.
 *
 * The spine is an index, not a trace: its order comes from the graph alone, so
 * selecting a different run repaints the status dots without moving a row.
 * Loop counts show as an `8×` badge rather than expanding - per-iteration detail
 * belongs to the waterfall and the node inspector, which have a time axis to
 * spend on it.
 */

import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight, Folder, FolderOpen, Workflow as WorkflowIcon } from "lucide-react";

import { NODE_TYPE_ICONS } from "~/components/workflow/step-io";
import { runStatusChip } from "~/lib/workflow-view";
import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { cn } from "~/utils/cn";
import type { CanvasNodeKind } from "./canvas-model";
import { visibleSpineRows, type SpineEntry, type SpineLeaf } from "./workflow-spine-model";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Graph node kind -> the `NODE_TYPE_ICONS` key, so spine and map icons agree. */
const KIND_ICON_KEY: Record<CanvasNodeKind, string> = {
  trigger: "trigger",
  agent: "agent",
  human: "checkpoint",
  file_upload: "file_upload",
};

export type WorkflowSpineProps = {
  entries: readonly SpineEntry[];
  /** Selected graph node id - drives (and is driven by) map / waterfall selection. */
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string, kind: CanvasNodeKind) => void;
  /**
   * Per-node run status for the selected run; omit or pass null outside run
   * mode and the spine renders as a pure structure index with no dots.
   */
  statusByNode?: Readonly<Record<string, WorkflowRunStatus>> | null;
  /** Wrapper sizing/layout classes (e.g. "w-[200px] shrink-0"). */
  className?: string;
};

/**
 * Status is shown as a dot rather than a chip: at spine density a chip's label
 * would crowd out the node name, and the name is what the row is for.
 * `pending` and `skipped` read as outlines - "no time recorded" must never look
 * like a filled terminal state (the four-states problem).
 */
function StatusDot({ status }: { status: WorkflowRunStatus }) {
  const chip = runStatusChip(status);
  const hollow = status === "pending";
  return (
    <span
      aria-hidden
      className="size-2 shrink-0 rounded-full border border-solid"
      style={
        hollow
          ? { backgroundColor: "transparent", borderColor: chip.color }
          : { backgroundColor: chip.color, borderColor: chip.color }
      }
    />
  );
}

function LeafRow({
  leaf,
  selected,
  status,
  onSelect,
}: {
  leaf: SpineLeaf;
  selected: boolean;
  status: WorkflowRunStatus | null;
  onSelect: ((nodeId: string, kind: CanvasNodeKind) => void) | undefined;
}) {
  const { t } = useTranslation("common");
  const Icon = NODE_TYPE_ICONS[KIND_ICON_KEY[leaf.kind]] ?? WorkflowIcon;
  const interactive = onSelect != null;
  // One tooltip for the whole row: a tooltip nested inside the row's own
  // trigger would never get to open.
  const hint = [
    leaf.label,
    leaf.sublabel,
    leaf.iterations != null && leaf.iterations > 1
      ? t("workflow.inspector.executions", { count: leaf.iterations, defaultValue: "{{count}} executions" })
      : null,
    status != null ? runStatusChip(status).label : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Tooltip label={hint}>
      <button
        type="button"
        // Not a real button when there is nowhere to go - keeps the row out of the
        // tab order instead of offering focus that does nothing. Inert rather than
        // `disabled`, so it still reports hover for the tooltip.
        tabIndex={interactive ? undefined : -1}
        aria-disabled={!interactive || undefined}
        aria-current={selected ? "true" : undefined}
        onClick={interactive ? () => onSelect!(leaf.id, leaf.kind) : undefined}
        className={cn(
          "flex w-full items-center gap-2 rounded-[8px] border border-solid border-transparent py-1.5 pr-2 text-left transition-colors duration-fast ease-out",
          interactive && "cursor-pointer hover:bg-[var(--bg-tertiary)]",
          interactive && "focus:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          selected && "border-[var(--accent-orange)]/40 bg-[var(--accent-orange-tint)] hover:bg-[var(--accent-orange-tint)]",
        )}
        style={{ paddingLeft: `${8 + leaf.depth * 14}px` }}
      >
        <Icon
          className={cn("size-3.5 shrink-0", selected ? "text-[var(--accent-orange)]" : "text-[var(--text-muted)]")}
          strokeWidth={2}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-[var(--text-primary)]">
          {leaf.label}
        </span>
        {leaf.sublabel != null ? (
          <span className="shrink-0 text-[10px] font-medium text-[var(--text-disabled)] tabular-nums">
            {leaf.sublabel}
          </span>
        ) : null}
        {leaf.iterations != null && leaf.iterations > 1 ? (
          <span
            className="shrink-0 rounded-[4px] bg-[var(--accent-orange-tint)] px-1 text-[9px] font-bold text-[var(--accent-orange)] tabular-nums"
          >
            {leaf.iterations}×
          </span>
        ) : null}
        {status != null ? <StatusDot status={status} /> : null}
      </button>
    </Tooltip>
  );
}

export function WorkflowSpine({
  entries,
  selectedNodeId = null,
  onSelectNode,
  statusByNode = null,
  className,
}: WorkflowSpineProps) {
  // Groups start expanded: the spine's job is to orient, and a collapsed tree
  // hides exactly the concurrency it exists to disclose.
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<ReadonlySet<string>>(() => new Set());

  function toggleGroup(groupId: string) {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }

  const { t } = useTranslation("common");

  if (entries.length === 0) {
    return (
      <div className={cn("flex flex-col", className)}>
        <p className="px-2 py-3 text-[12px] leading-[16px] text-[var(--text-disabled)]">
          {t("workflow.spine.empty", "No stages yet. Add nodes on the canvas to build the spine.")}
        </p>
      </div>
    );
  }

  const rows = visibleSpineRows(entries, collapsedGroupIds);

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div
        role="tree"
        aria-label={t("workflow.spine.ariaLabel", "Workflow stages")}
        className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto"
      >
        {rows.map((row) => {
          if (row.type === "group") {
            const collapsed = collapsedGroupIds.has(row.id);
            const Chevron = collapsed ? ChevronRight : ChevronDown;
            const FolderGlyph = collapsed ? Folder : FolderOpen;
            return (
              <button
                key={row.id}
                type="button"
                role="treeitem"
                aria-expanded={!collapsed}
                onClick={() => toggleGroup(row.id)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-[8px] py-1.5 pr-2 text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                style={{ paddingLeft: `${8 + row.depth * 14}px` }}
              >
                <FolderGlyph className="size-3.5 shrink-0 text-[var(--accent-blue)]" strokeWidth={2} aria-hidden />
                <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-[var(--text-primary)]">
                  {row.label}
                  <span className="text-[var(--text-disabled)]">/</span>
                </span>
                <span className="shrink-0 text-[10px] font-medium text-[var(--text-disabled)] tabular-nums">
                  {row.children.length}
                </span>
                <Chevron className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              </button>
            );
          }
          return (
            <div key={`${row.kind}:${row.id}`} role="treeitem" aria-selected={selectedNodeId === row.id}>
              <LeafRow
                leaf={row}
                selected={selectedNodeId === row.id}
                status={statusByNode?.[row.id] ?? null}
                onSelect={onSelectNode}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
