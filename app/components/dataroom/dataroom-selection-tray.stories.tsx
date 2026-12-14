import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type MouseEvent as ReactMouseEvent } from "react";

import { ContextMenu, type ContextMenuPoint } from "~/components/ui/molecules/context-menu";
import type { DataroomResource } from "./dataroom-data";
import { DataroomDeleteConfirm } from "./dataroom-delete-confirm";
import { ResourceMenuItems, type BulkResourceAction } from "./dataroom-resource-menu";
import { DataroomSelectionTray } from "./dataroom-selection-tray";
import { STORY_FILES, STORY_FOLDERS } from "./dataroom-story-fixtures";

/**
 * The tray over a grid, wired the way the dataroom route wires it: the tray's own menu,
 * a right-click menu on any card and the delete confirm all open above the tray, which
 * stays above the page it floats over.
 */
function TrayHarness({ initialSelection }: { initialSelection: string[] }) {
  const resources: DataroomResource[] = [...STORY_FOLDERS, ...STORY_FILES];
  const byId = new Map(resources.map((resource) => [resource.id, resource]));
  const [selectionIds, setSelectionIds] = useState(initialSelection);
  const [contextMenu, setContextMenu] = useState<{ point: ContextMenuPoint; resources: DataroomResource[] } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DataroomResource[] | null>(null);
  const selected = selectionIds.map((id) => byId.get(id)).filter((r): r is DataroomResource => r != null);

  const onBulkAction: BulkResourceAction = (action, items) => {
    if (action === "delete") setPendingDelete(items);
  };
  const onContextMenu = (event: ReactMouseEvent<HTMLDivElement>) => {
    const id = (event.target as HTMLElement).closest("[data-resource-id]")?.getAttribute("data-resource-id");
    const resource = id ? byId.get(id) : undefined;
    if (!id || !resource) return;
    event.preventDefault();
    const inSelection = selectionIds.includes(id);
    if (!inSelection) setSelectionIds([id]);
    setContextMenu({ point: { x: event.clientX, y: event.clientY }, resources: inSelection ? selected : [resource] });
  };

  return (
    <>
      <div onContextMenu={onContextMenu} className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
        {[...resources, ...resources].map((resource, index) => (
          <div
            key={`${resource.id}-${index}`}
            data-resource-id={resource.id}
            className="flex h-24 items-end rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 text-small font-medium text-[var(--text-primary)]"
          >
            {resource.name}
          </div>
        ))}
      </div>
      <DataroomSelectionTray
        resources={selected}
        folders={STORY_FOLDERS}
        onRemove={(id) => setSelectionIds((prev) => prev.filter((x) => x !== id))}
        onClear={() => setSelectionIds([])}
        onChatWithScope={() => {}}
        onResourceAction={(action, resource) => {
          if (action === "delete") setPendingDelete([resource]);
        }}
        onBulkAction={onBulkAction}
      />
      {contextMenu && (
        <ContextMenu
          key={`${contextMenu.point.x},${contextMenu.point.y}`}
          point={contextMenu.point}
          onClose={() => setContextMenu(null)}
          label="Resource actions"
        >
          <ResourceMenuItems
            resources={contextMenu.resources}
            folders={STORY_FOLDERS}
            onResourceAction={(action, resource) => {
              if (action === "delete") setPendingDelete([resource]);
            }}
            onBulkAction={onBulkAction}
          />
        </ContextMenu>
      )}
      <DataroomDeleteConfirm
        resources={pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => setSelectionIds((prev) => prev.filter((id) => !pendingDelete?.some((r) => r.id === id)))}
      />
    </>
  );
}

const meta = {
  title: "Features/Dataroom/SelectionTray",
  component: TrayHarness,
  args: { initialSelection: [STORY_FILES[0].id, STORY_FILES[1].id, STORY_FOLDERS[0].id] },
} satisfies Meta<typeof TrayHarness>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Three items picked: the tray's menu, a right-click on a card and Delete all open above it. */
export const Selection: Story = {};

/** One item, the shape a right-click on an unselected card leaves behind. */
export const SingleItem: Story = { args: { initialSelection: [STORY_FILES[2].id] } };
