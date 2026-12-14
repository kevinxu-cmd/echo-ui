import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { DataroomResource } from "./dataroom-data";
import { DataroomDeleteConfirm } from "./dataroom-delete-confirm";
import { DataroomSectionModal, type DataroomSectionModalState } from "./dataroom-section-modal";
import { STORY_FILES, STORY_FOLDERS } from "./dataroom-story-fixtures";

const STATE: DataroomSectionModalState = { kind: "files", title: "Legal", files: STORY_FILES.slice(0, 3) };

function Harness({ onClose = vi.fn(), onConfirm = vi.fn() }: { onClose?: () => void; onConfirm?: () => void }) {
  const [pendingDelete, setPendingDelete] = useState<DataroomResource[] | null>(null);
  return (
    <>
      <DataroomSectionModal
        state={STATE}
        allFiles={STORY_FILES}
        selectionSet={new Set()}
        processingFor={() => undefined}
        cardHandlers={{
          folders: STORY_FOLDERS,
          onResourceClick: () => {},
          onResourceDoubleClick: () => {},
          onResourceAction: (action, resource) => {
            if (action === "delete") setPendingDelete([resource]);
          },
        }}
        onClose={onClose}
        onCreateFolder={() => {}}
      />
      <DataroomDeleteConfirm resources={pendingDelete} onClose={() => setPendingDelete(null)} onConfirm={onConfirm} />
    </>
  );
}

describe("DataroomSectionModal", () => {
  it("is a dialog named by its section, with the count and one Close", async () => {
    render(<Harness />);
    const dialog = await screen.findByRole("dialog", { name: "Legal" });
    expect(within(dialog).getByText("3 files")).toBeInTheDocument();
    expect(within(dialog).getAllByRole("button", { name: "Close" })).toHaveLength(1);
  });

  it("closes once on Escape", async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("opens a card's menu over the dialog and stacks the delete confirm on top", async () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const user = userEvent.setup();
    render(<Harness onClose={onClose} onConfirm={onConfirm} />);

    await user.click(await screen.findByRole("button", { name: `Actions for ${STORY_FILES[1].name}` }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));

    const confirm = await screen.findByRole("dialog", { name: `Delete "${STORY_FILES[1].name}"?` });
    // Escape closes only the top layer: the confirm, not the section behind it.
    await user.keyboard("{Escape}");
    await waitFor(() => expect(confirm).not.toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Legal" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: `Actions for ${STORY_FILES[1].name}` }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(within(await screen.findByRole("dialog", { name: /^Delete/ })).getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
