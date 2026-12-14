import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Modal, ModalBody, ModalContent, ModalHeader, ModalTitle } from "~/components/ui/organisms/modal";
import { DataroomSelectionTray } from "./dataroom-selection-tray";
import type { DataroomFile, DataroomFolder, DataroomPermissions } from "./dataroom-data";

const ALL: DataroomPermissions = { canEdit: true, canDelete: true, canMove: true, canShare: true };

const folders: DataroomFolder[] = [
  {
    id: "legal",
    type: "folder",
    parentId: "org-root",
    name: "Legal",
    folderKind: "user",
    systemRole: null,
    description: "",
    owner: "-",
    visibility: "Org-wide",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    permissions: ALL,
    pinned: false,
    documentCount: 0,
    folderCount: 0,
  },
  {
    id: "research",
    type: "folder",
    parentId: "org-root",
    name: "Research",
    folderKind: "user",
    systemRole: null,
    description: "",
    owner: "-",
    visibility: "Org-wide",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    permissions: ALL,
    pinned: false,
    documentCount: 0,
    folderCount: 0,
  },
];

function file(id: string, name: string, permissions: DataroomPermissions = ALL): DataroomFile {
  return {
    id,
    type: "file",
    name,
    kind: "pdf",
    bytes: 10,
    folderId: "legal",
    folderIds: ["legal"],
    content: "",
    description: "",
    owner: "-",
    visibility: "Org-wide",
    uploadedBy: "-",
    createdAt: "",
    addedAt: "",
    updatedAt: "",
    hasStoredOriginal: true,
    hasPreviewPdf: false,
    pageCount: null,
    permissions,
    pinned: false,
  };
}

function renderTray(files: DataroomFile[], onBulkAction = vi.fn()) {
  const utils = render(
    <DataroomSelectionTray
      resources={files}
      folders={folders}
      onRemove={vi.fn()}
      onClear={vi.fn()}
      onResourceAction={vi.fn()}
      onBulkAction={onBulkAction}
    />,
  );
  return { ...utils, onBulkAction };
}

describe("DataroomSelectionTray", () => {
  it("offers move, share, and delete for the whole selection", async () => {
    const { onBulkAction } = renderTray([file("a", "BUILD.md"), file("b", "Notes.pdf")]);
    await userEvent.click(screen.getByRole("button", { name: "Actions for 2 selected items" }));

    expect(screen.getByRole("menuitem", { name: /Move to/ })).toBeEnabled();
    expect(screen.getByRole("menuitem", { name: /Share to/ })).toBeEnabled();

    await userEvent.click(screen.getByRole("menuitem", { name: "Delete 2 files" }));
    expect(onBulkAction).toHaveBeenCalledWith(
      "delete",
      expect.arrayContaining([expect.objectContaining({ id: "a" }), expect.objectContaining({ id: "b" })]),
    );
  });

  it("disables an action the whole selection cannot do, and says why", async () => {
    const readOnly: DataroomPermissions = {
      canEdit: false,
      canDelete: false,
      canMove: false,
      canShare: false,
    };
    const { onBulkAction } = renderTray([file("a", "BUILD.md"), file("b", "Locked.pdf", readOnly)]);
    await userEvent.click(screen.getByRole("button", { name: "Actions for 2 selected items" }));

    // A menu row is not a native control, so disabled is announced through aria-disabled.
    const remove = screen.getByRole("menuitem", { name: "Delete 2 files" });
    expect(remove).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(remove);
    expect(onBulkAction).not.toHaveBeenCalled();
    expect(screen.getByText("1 item is read-only for you")).toBeInTheDocument();
  });
});

describe("DataroomSelectionTray over a dialog", () => {
  it("takes a press without closing the View all dialog under it", async () => {
    // jsdom has no Tailwind stylesheet, so the tray's pointer-events-auto never applies here.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onOpenChange = vi.fn();
    const onClear = vi.fn();
    render(
      <>
        <Modal defaultOpen onOpenChange={onOpenChange}>
          <ModalContent>
            <ModalHeader>
              <ModalTitle>Folders</ModalTitle>
            </ModalHeader>
            <ModalBody>grid</ModalBody>
          </ModalContent>
        </Modal>
        <DataroomSelectionTray
          resources={[file("a", "BUILD.md")]}
          folders={folders}
          onRemove={vi.fn()}
          onClear={onClear}
          onResourceAction={vi.fn()}
          onBulkAction={vi.fn()}
          overDialog
        />
      </>,
    );

    // The dialog hides everything outside itself from the accessibility tree, the tray included.
    await user.click(await screen.findByRole("button", { name: "Clear selection", hidden: true }));
    expect(onClear).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Folders" })).toBeInTheDocument();
  });
});
