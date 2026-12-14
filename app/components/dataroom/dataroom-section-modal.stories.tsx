import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type MouseEvent as ReactMouseEvent } from "react";
import { createMemoryRouter, RouterProvider } from "react-router";

import { Button } from "~/components/ui/atoms/button";
import { AttachUrlDialog } from "./dataroom-attach-url-dialog";
import { ContextMenu, type ContextMenuPoint } from "~/components/ui/molecules/context-menu";
import type { DataroomFile, DataroomResource } from "./dataroom-data";
import { DataroomDeleteConfirm } from "./dataroom-delete-confirm";
import { ResourceMenuItems, type BulkResourceAction } from "./dataroom-resource-menu";
import { DataroomSectionModal, type DataroomSectionModalState } from "./dataroom-section-modal";
import type { ResourceHandlers } from "./dataroom-cards";
import { STORY_FILES, STORY_FOLDERS } from "./dataroom-story-fixtures";

const FILES_STATE: DataroomSectionModalState = { kind: "files", title: "Legal", files: STORY_FILES, uploadFolder: STORY_FOLDERS[0] };
const FOLDERS_STATE: DataroomSectionModalState = {
  kind: "folders",
  title: "Organization",
  folders: STORY_FOLDERS,
  shortcutFolder: STORY_FOLDERS[0],
};

/**
 * The section modal wired the way the dataroom route wires it: the card kebab
 * and the right-click menu share one set of rows, Delete stacks a confirm on
 * top, and Attach source URL stacks its own dialog.
 */
function SectionModalHarness({ initial }: { initial: DataroomSectionModalState }) {
  const [state, setState] = useState<DataroomSectionModalState | null>(initial);
  const [selectionIds, setSelectionIds] = useState<string[]>([]);
  const [contextMenu, setContextMenu] = useState<{ point: ContextMenuPoint; resources: DataroomResource[] } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<DataroomResource[] | null>(null);
  const [attachTarget, setAttachTarget] = useState<DataroomFile | null>(null);
  const resources: DataroomResource[] = [...STORY_FOLDERS, ...STORY_FILES];
  const byId = new Map(resources.map((resource) => [resource.id, resource]));
  const selected = selectionIds.map((id) => byId.get(id)).filter((r): r is DataroomResource => r != null);

  const onResourceAction: ResourceHandlers["onResourceAction"] = (action, resource) => {
    if (action === "delete") setPendingDelete([resource]);
    else if (action === "attach-url" && resource.type === "file") setAttachTarget(resource);
    else if (action === "preview") setState(null);
  };
  const onBulkAction: BulkResourceAction = (action, items) => {
    if (action === "delete") setPendingDelete(items);
  };
  const toggle = (id: string) =>
    setSelectionIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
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
      <Button variant="outline" onClick={() => setState(initial)}>
        View all
      </Button>
      <DataroomSectionModal
        state={state}
        allFiles={STORY_FILES}
        selectionSet={new Set(selectionIds)}
        processingFor={() => undefined}
        cardHandlers={{
          folders: STORY_FOLDERS,
          onResourceClick: (resource, event) => {
            if (event.shiftKey) toggle(resource.id);
          },
          onResourceDoubleClick: () => setState(null),
          onResourceAction,
        }}
        onContextMenu={onContextMenu}
        onClose={() => setState(null)}
        onCreateFolder={() => setState(null)}
        onMarqueeSelect={setSelectionIds}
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
            onResourceAction={onResourceAction}
            onBulkAction={onBulkAction}
          />
        </ContextMenu>
      )}
      <DataroomDeleteConfirm
        resources={pendingDelete}
        onClose={() => setPendingDelete(null)}
        // Slow enough to see the busy state; the dialog closes when it settles.
        onConfirm={() => new Promise((resolve) => setTimeout(resolve, 4000))}
      />
      {attachTarget && (
        <AttachUrlDialog
          documentId={attachTarget.id}
          documentName={attachTarget.name}
          currentUrl={attachTarget.importSourceUrl ?? null}
          onClose={() => setAttachTarget(null)}
        />
      )}
    </>
  );
}

const meta = {
  title: "Features/Dataroom/SectionModal",
  component: SectionModalHarness,
  args: { initial: FILES_STATE },
  decorators: [
    (Story) => {
      // The attach dialog submits through a fetcher; the action answers after a beat.
      const router = createMemoryRouter([
        {
          id: "root",
          path: "*",
          element: <Story />,
          action: () => new Promise((resolve) => setTimeout(() => resolve({ ok: true }), 4000)),
        },
      ]);
      return <RouterProvider router={router} />;
    },
  ],
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof SectionModalHarness>;
export default meta;

type Story = StoryObj<typeof meta>;

/** "View all" on a files section: kebab, right-click and drag-select all work over it. */
export const Files: Story = {};

/** "View all" on a folders section, ending in the upload / new folder shortcut tile. */
export const Folders: Story = { args: { initial: FOLDERS_STATE } };
