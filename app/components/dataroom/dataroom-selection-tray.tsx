/**
 * Selection tray: ONE floating card listing every shift-clicked resource, with
 * the bulk actions for the whole selection. Draggable from its grip so it never
 * blocks the grid; sits above the upload/processing toast.
 *
 * It deliberately does not stack or layer: an earlier version drew decorative
 * cards behind itself to suggest a pile of toasts, which read as stray toasts
 * once the list moved inside this one card.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown, Folder, GripVertical, ListFilter, ListX, X } from "lucide-react";
import {
  CONNECTOR_PROVIDER_ICON,
  FileKindBadge,
} from "~/components/dataroom/dataroom-cards";
import type { ResourceAction } from "~/components/dataroom/dataroom-cards";
import type { DataroomFolder, DataroomResource } from "~/components/dataroom/dataroom-data";
import {
  SelectionActionsMenu,
  type BulkResourceAction,
} from "~/components/dataroom/dataroom-resource-menu";
import { Portal } from "~/components/ui/atoms/portal";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { cn } from "~/utils/cn";

const TRAY_WIDTH = 312;
/** Vertical gap between this tray and whatever sits below it. */
const STACK_GAP = 8;

function ResourceGlyph({ resource }: { resource: DataroomResource }) {
  if (resource.type === "file") return <FileKindBadge kind={resource.kind} size={6} />;
  if (resource.type === "folder") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-blue-tint)] text-[var(--accent-blue)]" aria-hidden>
        <Folder className="size-3.5" strokeWidth={2} />
      </span>
    );
  }
  const Icon = CONNECTOR_PROVIDER_ICON[resource.provider];
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-tertiary)] text-[var(--text-secondary)]" aria-hidden>
      <Icon className="size-3.5" strokeWidth={2} />
    </span>
  );
}

export function DataroomSelectionTray({
  resources,
  folders,
  onRemove,
  onClear,
  onChatWithScope,
  onResourceAction,
  onBulkAction,
  stackAboveUploadToast = false,
  overDialog = false,
}: {
  resources: DataroomResource[];
  folders: DataroomFolder[];
  onRemove: (id: string) => void;
  onClear: () => void;
  onChatWithScope?: (scope: "include" | "exclude", fileIds: string[]) => void;
  onResourceAction: (action: ResourceAction, resource: DataroomResource, detail?: string) => void;
  /** Move / share / delete applied to everything in the tray. */
  onBulkAction: BulkResourceAction;
  /** Sit above the upload/processing toast when both occupy bottom-right. */
  stackAboveUploadToast?: boolean;
  /** A dialog (View all) is open: float above it and stay usable over its backdrop. */
  overDialog?: boolean;
}) {
  const { t } = useTranslation("common");
  const [expanded, setExpanded] = useState(true);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  /** Extra bottom offset so the tray stacks 8px above the upload toast. */
  const [stackOffset, setStackOffset] = useState(0);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const trayRef = useRef<HTMLDivElement>(null);

  // The upload toast and the app-wide notification stack share this tray's
  // bottom-right anchor, and both grow and shrink on their own. Track whichever
  // is on screen and float above the taller one, so a toast fired BY a tray
  // action ("Moved 2 items to Dev") is never hidden behind the tray that
  // started it.
  useEffect(() => {
    const targets: Element[] = [];
    const uploadToast = stackAboveUploadToast
      ? document.querySelector('[aria-label="Upload and processing status"]')
      : null;
    if (uploadToast) targets.push(uploadToast);
    // By attribute, not by its translated label, which is not "Notifications" in zh-TW.
    const notifications = document.querySelector("[data-echo-toaster]");
    if (notifications) targets.push(notifications);
    if (targets.length === 0) {
      setStackOffset(0);
      return;
    }
    const update = () => {
      const tallest = targets.reduce(
        (max, el) => Math.max(max, el.getBoundingClientRect().height),
        0,
      );
      setStackOffset(tallest > 0 ? tallest + STACK_GAP : 0);
    };
    update();
    const observer = new ResizeObserver(update);
    for (const target of targets) observer.observe(target);
    return () => observer.disconnect();
  }, [stackAboveUploadToast, resources.length]);

  // Layers at one z-index stack in DOM order. Re-append the tray after the dialog that just
  // opened, so it sits over that dialog's backdrop while a menu or confirm opened afterwards
  // (from the tray or the dialog) still lands on top of it. The frame lets Radix mount the
  // dialog's portal first; it fires before the next paint.
  // shortcut: the dialog's aria-hidden and focus trap still cover the tray, so a press works but
  // Tab and screen readers cannot reach it there; borrow a focus scope like the toaster's F8 if needed.
  useEffect(() => {
    if (!overDialog) return;
    const frame = requestAnimationFrame(() => {
      const host = trayRef.current?.parentElement;
      if (host && host !== document.body) document.body.appendChild(host);
    });
    return () => cancelAnimationFrame(frame);
  }, [overDialog]);

  // Re-anchor cleanly whenever the tray empties.
  useEffect(() => {
    if (resources.length === 0) {
      setOffset({ x: 0, y: 0 });
      setExpanded(true);
    }
  }, [resources.length]);

  const fileIds = resources.filter((r) => r.type === "file").map((r) => r.id);

  if (resources.length === 0) return null;

  const onGripPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (dragRef.current) return; // ignore extra touch points mid-drag
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseX: offset.x,
      baseY: offset.y,
    };
  };

  const onGripPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const el = trayRef.current;
    let x = drag.baseX + (e.clientX - drag.startX);
    let y = drag.baseY + (e.clientY - drag.startY);
    if (el) {
      // Anchored bottom-right; offsets are deltas from that anchor. Clamp so
      // the tray stays inside the viewport with a small margin.
      const rect = el.getBoundingClientRect();
      const minX = -(window.innerWidth - rect.width - 24);
      const minY = -(window.innerHeight - rect.height - 24);
      x = Math.min(8, Math.max(minX, x));
      y = Math.min(8, Math.max(minY, y));
    }
    setOffset({ x, y });
  };

  const onGripPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  const visible = expanded ? resources : resources.slice(-1);
  const hiddenCount = resources.length - visible.length;

  return (
    <Portal>
      <div
        ref={trayRef}
        role="region"
        aria-label={t("dataroom.tray.label", "Selection tray, {{count}} selected", { count: resources.length })}
        // Modal reads a press in here as not outside the dialog under it.
        data-echo-over-dialog={overDialog ? "" : undefined}
        // Above the page (its cards top out at z-10), under every Radix menu and dialog (z-50):
        // its own menu, a right-click menu and the delete confirm all open over it. Over a dialog
        // it joins their layer (see the effect above) and opts back in to the pointer events the
        // dialog turns off outside itself.
        className={cn(
          "um-toast fixed right-6 transition-[bottom] duration-base ease-out",
          overDialog ? "pointer-events-auto z-overlay" : "z-dock",
        )}
        style={{
          width: TRAY_WIDTH,
          bottom: 24 + stackOffset,
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        }}
      >
        <div className="relative overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] shadow-elevation-2">
          {/* Header */}
          <div className="flex items-center gap-1 border-b border-solid border-[var(--border-subtle)] py-1.5 pl-1 pr-1.5">
            <button
              type="button"
              aria-label={t("dataroom.tray.move", "Move selection tray")}
              onPointerDown={onGripPointerDown}
              onPointerMove={onGripPointerMove}
              onPointerUp={onGripPointerUp}
              onPointerCancel={onGripPointerUp}
              className="flex size-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-[8px] text-[var(--text-disabled)] hover:text-[var(--text-secondary)] active:cursor-grabbing focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <GripVertical className="size-4" strokeWidth={2} aria-hidden />
            </button>
            <p className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]">
              {t("dataroom.countSelected", "{{count}} selected", { count: resources.length })}
            </p>
            <SelectionActionsMenu
              resources={resources}
              folders={folders}
              onResourceAction={onResourceAction}
              onBulkAction={onBulkAction}
            />
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={
                expanded
                  ? t("dataroom.tray.collapse", "Collapse selection list")
                  : t("dataroom.tray.expand", "Expand selection list")
              }
              onClick={() => setExpanded((v) => !v)}
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <ChevronDown
                className={cn("size-4 transition-transform duration-base ease-out", !expanded && "rotate-180")}
                strokeWidth={2}
                aria-hidden
              />
            </button>
            <button
              type="button"
              aria-label={t("dataroom.tray.clear", "Clear selection")}
              onClick={onClear}
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <X className="size-4" strokeWidth={2} aria-hidden />
            </button>
          </div>

          {/* Items */}
          <ul className="max-h-[200px] overflow-y-auto p-1">
            {hiddenCount > 0 && (
              <li className="px-2 py-1 text-[11px] leading-4 text-[var(--text-muted)]">
                {t("dataroom.moreItems", { count: hiddenCount, defaultValue: "+{{count}} more in the stack" })}
              </li>
            )}
            {visible.map((resource) => (
              <li key={resource.id} className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)]">
                <ResourceGlyph resource={resource} />
                <Tooltip label={resource.name}>
                  <span className="min-w-0 flex-1 truncate text-small text-[var(--text-primary)]">
                    {resource.name}
                  </span>
                </Tooltip>
                <button
                  type="button"
                  aria-label={t("dataroom.tray.remove", "Remove {{name}} from selection", { name: resource.name })}
                  onClick={() => onRemove(resource.id)}
                  className="flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <X className="size-3" strokeWidth={2} aria-hidden />
                </button>
              </li>
            ))}
          </ul>

          {onChatWithScope && fileIds.length > 0 && (
            <div className="flex gap-1.5 border-t border-solid border-[var(--border-subtle)] px-1.5 py-1.5">
              <button
                type="button"
                onClick={() => onChatWithScope("include", fileIds)}
                className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent-orange)] px-2 py-1.5 text-small font-medium leading-4 text-[var(--text-inverse)] transition-opacity duration-fast ease-out hover:opacity-90 active:opacity-80 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                <ListFilter className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                {t("dataroom.includeInChat", "Include in Chat")}
              </button>
              <button
                type="button"
                onClick={() => onChatWithScope("exclude", fileIds)}
                className="flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-2 py-1.5 text-small font-medium leading-4 text-[var(--text-primary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] active:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                <ListX className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                {t("dataroom.excludeInChat", "Exclude in Chat")}
              </button>
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}
