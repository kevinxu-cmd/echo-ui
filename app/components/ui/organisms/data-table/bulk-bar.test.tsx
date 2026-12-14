import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BulkBar, type BulkBarAction } from "./bulk-bar";
import { Modal, ModalContent, ModalTitle } from "~/components/ui/organisms/modal";

function Harness({ count, actions }: { count: number; actions?: BulkBarAction[] }) {
  return (
    <div>
      <BulkBar
        count={count}
        keys={["1"]}
        actions={actions ?? [{ label: "Delete", onAction: vi.fn() }]}
        onClear={vi.fn()}
      />
    </div>
  );
}

describe("BulkBar keyboard path", () => {
  it("moves focus into the toolbar when the jump affordance is activated", () => {
    render(<Harness count={2} />);
    const jump = screen.getByRole("button", { name: /jump to bulk actions/i });
    jump.focus();
    fireEvent.click(jump);
    const toolbar = screen.getByRole("toolbar", { name: /bulk actions/i });
    expect(document.activeElement).toBe(toolbar);
  });

  it("sends focus back to the jump affordance on Escape from the toolbar", () => {
    render(<Harness count={2} />);
    const jump = screen.getByRole("button", { name: /jump to bulk actions/i });
    fireEvent.click(jump);
    const toolbar = screen.getByRole("toolbar", { name: /bulk actions/i });
    expect(document.activeElement).toBe(toolbar);

    fireEvent.keyDown(toolbar, { key: "Escape" });
    expect(document.activeElement).toBe(jump);
  });

  it("sends focus back to the jump affordance on Shift+Tab off the toolbar's first control", () => {
    render(<Harness count={2} />);
    const jump = screen.getByRole("button", { name: /jump to bulk actions/i });
    fireEvent.click(jump);
    const toolbar = screen.getByRole("toolbar", { name: /bulk actions/i });

    fireEvent.keyDown(toolbar, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(jump);
  });
});

describe("BulkBar menu actions", () => {
  it("asks for a value through a menu and hands it over with the selected keys", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Harness
        count={1}
        actions={[
          {
            label: "Change role",
            menuLabel: "Set role to",
            options: [
              { value: "admin", label: "Admin" },
              { value: "member", label: "Member" },
            ],
            onSelect,
          },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Change role" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Set role to")).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Admin" }));
    expect(onSelect).toHaveBeenCalledWith(["1"], "admin");
  });
});

describe("BulkBar inside a dialog", () => {
  function InDialog({ onAction, onOpenChange }: { onAction: () => void; onOpenChange: (open: boolean) => void }) {
    return (
      <Modal open onOpenChange={onOpenChange}>
        <ModalContent>
          <ModalTitle>Members</ModalTitle>
          <Harness count={2} actions={[{ label: "Deactivate", onAction }]} />
        </ModalContent>
      </Modal>
    );
  }

  it("renders the toolbar inside the dialog, where a modal leaves it usable", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const onOpenChange = vi.fn();
    render(<InDialog onAction={onAction} onOpenChange={onOpenChange} />);
    const dialog = screen.getByRole("dialog", { name: "Members" });
    const toolbar = within(dialog).getByRole("toolbar", { name: /bulk actions/i });
    await user.click(within(toolbar).getByRole("button", { name: "Deactivate" }));
    expect(onAction).toHaveBeenCalledWith(["1"]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("steps back to the jump button on Escape instead of closing the dialog", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<InDialog onAction={vi.fn()} onOpenChange={onOpenChange} />);
    const jump = screen.getByRole("button", { name: /jump to bulk actions/i });
    await user.click(jump);
    expect(screen.getByRole("toolbar", { name: /bulk actions/i })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(jump).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
