// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { resetToasts } from "~/lib/toast-store";
import { holdExitAnimations } from "../../../../test/hold-exit-animations";
import { Menu, MenuContent, MenuItem, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger } from "../molecules/menu";
import { Popover, PopoverContent, PopoverTrigger } from "../molecules/popover";
import { Tooltip } from "../molecules/tooltip";
import { ConfirmDialog } from "./confirm-dialog";
import { Toaster, toast } from "./toaster";
import {
  Modal,
  ModalBody,
  ModalClose,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
} from "./modal";

/** A controlled dialog opened by a plain button, the way most feature dialogs are wired. */
function Controlled({ busy = false, withRef = false }: { busy?: boolean; withRef?: boolean }) {
  const [open, setOpen] = useState(false);
  const saveRef = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Rename
      </button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent busy={busy} initialFocus={withRef ? saveRef : undefined}>
          <ModalHeader>
            <ModalTitle>Rename agent</ModalTitle>
            <ModalDescription>Give this agent a clear name.</ModalDescription>
          </ModalHeader>
          <ModalBody>
            <label>
              Name
              <input />
            </label>
          </ModalBody>
          <ModalFooter>
            <ModalClose>Cancel</ModalClose>
            <button ref={saveRef} type="button">
              Save
            </button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("opens as a dialog and closes on Escape", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Modal onOpenChange={onOpenChange}>
        <ModalTrigger asChild><button>Open</button></ModalTrigger>
        <ModalContent>
          <ModalHeader><ModalTitle>Fork agent</ModalTitle></ModalHeader>
          <ModalBody>Body</ModalBody>
        </ModalContent>
      </Modal>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(await screen.findByRole("dialog", { name: "Fork agent" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("is named by its title and described by its description", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog", { name: "Rename agent" });
    expect(dialog).toHaveAccessibleDescription("Give this agent a clear name.");
  });

  it("leaves aria-describedby off when nothing describes the dialog", async () => {
    const user = userEvent.setup();
    render(
      <Modal>
        <ModalTrigger>Open</ModalTrigger>
        <ModalContent>
          <ModalHeader><ModalTitle>Untitled</ModalTitle></ModalHeader>
        </ModalContent>
      </Modal>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(await screen.findByRole("dialog", { name: "Untitled" })).not.toHaveAttribute("aria-describedby");
  });

  it("moves focus into the dialog, skipping the close button, and restores it on close", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    const opener = screen.getByRole("button", { name: "Rename" });
    await user.click(opener);
    await screen.findByRole("dialog");
    // The first tabbable in reading order is the body's field, not the corner X.
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("lands initial focus on the control passed as initialFocus", async () => {
    const user = userEvent.setup();
    render(<Controlled withRef />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await screen.findByRole("dialog");
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toHaveFocus());
  });

  it("falls back to the panel when the initialFocus target is disabled", async () => {
    const user = userEvent.setup();
    function DisabledTarget() {
      const publishRef = useRef<HTMLButtonElement>(null);
      return (
        <Modal>
          <ModalTrigger>Publish</ModalTrigger>
          <ModalContent initialFocus={publishRef}>
            <ModalHeader><ModalTitle>Publish agent</ModalTitle></ModalHeader>
            <ModalFooter>
              <button ref={publishRef} type="button" disabled>
                Confirm publish
              </button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      );
    }
    render(<DisabledTarget />);
    await user.click(screen.getByRole("button", { name: "Publish" }));
    const dialog = await screen.findByRole("dialog", { name: "Publish agent" });
    await waitFor(() => expect(dialog).toHaveFocus());
  });

  it("gives the close button an accessible name, and it closes the dialog", async () => {
    const user = userEvent.setup();
    render(<Controlled />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes on an outside press", async () => {
    // Radix marks <body> pointer-events: none under a modal; the press is still "outside".
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<Controlled />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await screen.findByRole("dialog");
    await user.pointer({ keys: "[MouseLeft]", target: document.body });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("stays open while busy: Escape, an outside press and the close button are all ignored", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<Controlled busy />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveAttribute("aria-busy", "true");

    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.pointer({ keys: "[MouseLeft]", target: document.body });
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toBeDisabled();
  });

  it("holds Escape and outside presses once busy turns on after the dialog opened", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onOpenChange = vi.fn();
    function Saving() {
      const [busy, setBusy] = useState(false);
      return (
        <Modal defaultOpen onOpenChange={onOpenChange}>
          <ModalContent busy={busy}>
            <ModalHeader><ModalTitle>Rename agent</ModalTitle></ModalHeader>
            <ModalFooter>
              <button type="button" onClick={() => setBusy(true)}>
                Save
              </button>
            </ModalFooter>
          </ModalContent>
        </Modal>
      );
    }
    render(<Saving />);
    await user.click(await screen.findByRole("button", { name: "Save" }));
    await user.keyboard("{Escape}");
    await user.pointer({ keys: "[MouseLeft]", target: document.body });
    expect(screen.getByRole("dialog", { name: "Rename agent" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("stacks a nested dialog: Escape closes only the top one and focus returns inside the parent", async () => {
    const user = userEvent.setup();
    render(
      <Modal>
        <ModalTrigger>Open settings</ModalTrigger>
        <ModalContent>
          <ModalHeader><ModalTitle>Team settings</ModalTitle></ModalHeader>
          <ModalBody>
            <Modal>
              <ModalTrigger>Remove member</ModalTrigger>
              <ModalContent size="xs">
                <ModalHeader><ModalTitle>Remove member?</ModalTitle></ModalHeader>
              </ModalContent>
            </Modal>
          </ModalBody>
        </ModalContent>
      </Modal>,
    );
    await user.click(screen.getByRole("button", { name: "Open settings" }));
    const childTrigger = await screen.findByRole("button", { name: "Remove member" });
    await user.click(childTrigger);
    expect(await screen.findByRole("dialog", { name: "Remove member?" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Remove member?" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Team settings" })).toBeInTheDocument();
    await waitFor(() => expect(childTrigger).toHaveFocus());

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes only a nested dialog on a press outside it, and not the parent on a press inside it", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onParentChange = vi.fn();
    render(
      <Modal defaultOpen onOpenChange={onParentChange}>
        <ModalContent>
          <ModalHeader><ModalTitle>Team settings</ModalTitle></ModalHeader>
          <ModalBody>
            <Modal>
              <ModalTrigger>Remove member</ModalTrigger>
              <ModalContent size="xs">
                <ModalHeader><ModalTitle>Remove member?</ModalTitle></ModalHeader>
                <ModalBody>They lose access to the team.</ModalBody>
              </ModalContent>
            </Modal>
          </ModalBody>
        </ModalContent>
      </Modal>,
    );
    await user.click(await screen.findByRole("button", { name: "Remove member" }));
    await user.click(await screen.findByText("They lose access to the team."));
    expect(screen.getByRole("dialog", { name: "Remove member?" })).toBeInTheDocument();

    await user.pointer({ keys: "[MouseLeft]", target: overlayOf("Remove member?") });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Remove member?" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Team settings" })).toBeInTheDocument();
    expect(onParentChange).not.toHaveBeenCalled();
  });
});

/** The backdrop Radix portals right before a dialog's panel. */
function overlayOf(title: string) {
  const overlay = screen.getByRole("dialog", { name: title }).previousElementSibling;
  if (!(overlay instanceof HTMLElement)) throw new Error(`no overlay before "${title}"`);
  return overlay;
}

/**
 * A dialog opened from inside "View all" but mounted beside it, not inside its content,
 * the way the libraries wire it: two separate Radix layers, neither a React child of the other.
 */
function Siblings({ onLowerChange }: { onLowerChange: (open: boolean) => void }) {
  const [lowerOpen, setLowerOpen] = useState(true);
  const [topOpen, setTopOpen] = useState(false);
  return (
    <>
      <Modal
        open={lowerOpen}
        onOpenChange={(next) => {
          setLowerOpen(next);
          onLowerChange(next);
        }}
      >
        <ModalContent size="xl">
          <ModalHeader><ModalTitle>All agents</ModalTitle></ModalHeader>
          <ModalBody>
            <button type="button" onClick={() => setTopOpen(true)}>
              Rename Support Triage
            </button>
          </ModalBody>
        </ModalContent>
      </Modal>
      {/* A browser runs React's microtask between a click's listeners, so the dialog has closed
          before Radix's document listener settles the press; flushSync does that here. */}
      <Modal open={topOpen} onOpenChange={(next) => flushSync(() => setTopOpen(next))}>
        <ModalContent size="sm">
          <ModalHeader><ModalTitle>Rename agent</ModalTitle></ModalHeader>
          <ModalBody>Names show in every chat.</ModalBody>
          <ModalFooter>
            <ModalClose>Cancel</ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}

/** The same, with a ConfirmDialog the caller mounts only while it is pending. */
function SiblingConfirm({ onLowerChange }: { onLowerChange: (open: boolean) => void }) {
  const [lowerOpen, setLowerOpen] = useState(true);
  const [pending, setPending] = useState(false);
  return (
    <>
      <Modal
        open={lowerOpen}
        onOpenChange={(next) => {
          setLowerOpen(next);
          onLowerChange(next);
        }}
      >
        <ModalContent size="xl">
          <ModalHeader><ModalTitle>All agents</ModalTitle></ModalHeader>
          <ModalBody>
            <button type="button" onClick={() => setPending(true)}>
              Delete Support Triage
            </button>
          </ModalBody>
        </ModalContent>
      </Modal>
      {pending ? (
        <ConfirmDialog
          open
          // As above: the confirm is gone before Radix settles the press.
          onOpenChange={(next) => (next ? undefined : flushSync(() => setPending(false)))}
          tone="destructive"
          title="Delete agent?"
          description="This can't be undone."
          confirmLabel="Delete agent"
          onConfirm={() => {}}
        />
      ) : null}
    </>
  );
}

describe("Modal stacked on a sibling Modal", () => {
  async function openTop(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole("button", { name: "Rename Support Triage" }));
    return screen.findByRole("dialog", { name: "Rename agent" });
  }

  it("keeps the lower dialog open on a press inside the top one, including on a control that closes it", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLowerChange = vi.fn();
    render(<Siblings onLowerChange={onLowerChange} />);
    await openTop(user);

    await user.click(screen.getByText("Names show in every chat."));
    expect(screen.getByRole("dialog", { name: "Rename agent" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Rename agent" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "All agents" })).toBeInTheDocument();
    expect(onLowerChange).not.toHaveBeenCalled();
  });

  it("keeps the lower dialog open while the top one animates out from its own Cancel", async () => {
    holdExitAnimations();
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLowerChange = vi.fn();
    render(<Siblings onLowerChange={onLowerChange} />);
    const lower = await screen.findByRole("dialog", { name: "All agents" });
    const top = await openTop(user);

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(top).toBeInTheDocument();
    expect(top).toHaveAttribute("data-state", "closed");
    // Still aria-hidden by the top panel until it unmounts, so held by reference.
    expect(lower).toBeInTheDocument();
    expect(lower).toHaveAttribute("data-state", "open");
    expect(onLowerChange).not.toHaveBeenCalled();
  });

  it("takes no second press on a top dialog that is animating out, and that press does not close the lower one", async () => {
    holdExitAnimations();
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLowerChange = vi.fn();
    render(<Siblings onLowerChange={onLowerChange} />);
    const lower = await screen.findByRole("dialog", { name: "All agents" });
    const top = await openTop(user);
    const topOverlay = overlayOf("Rename agent");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(top).toHaveAttribute("data-state", "closed");
    // Inert, so a browser sends the second press of a double click to the backdrop beneath it.
    expect(top).toHaveProperty("inert", true);
    await user.pointer({ keys: "[MouseLeft]", target: topOverlay });
    expect(lower).toHaveAttribute("data-state", "open");
    expect(onLowerChange).not.toHaveBeenCalled();
  });

  it("closes only the top dialog on Escape, then the lower one on the next", async () => {
    const user = userEvent.setup();
    const onLowerChange = vi.fn();
    render(<Siblings onLowerChange={onLowerChange} />);
    await openTop(user);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Rename agent" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "All agents" })).toBeInTheDocument();
    expect(onLowerChange).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onLowerChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("closes only the top dialog on a press on its backdrop, then the lower one on the next", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLowerChange = vi.fn();
    render(<Siblings onLowerChange={onLowerChange} />);
    await openTop(user);

    await user.pointer({ keys: "[MouseLeft]", target: overlayOf("Rename agent") });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Rename agent" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "All agents" })).toBeInTheDocument();
    expect(onLowerChange).not.toHaveBeenCalled();

    await user.pointer({ keys: "[MouseLeft]", target: overlayOf("All agents") });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onLowerChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("keeps the lower dialog open when a ConfirmDialog over it unmounts from its own Cancel", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onLowerChange = vi.fn();
    render(<SiblingConfirm onLowerChange={onLowerChange} />);
    await user.click(await screen.findByRole("button", { name: "Delete Support Triage" }));
    await screen.findByRole("dialog", { name: "Delete agent?" });

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Delete agent?" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "All agents" })).toBeInTheDocument();
    expect(onLowerChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Delete Support Triage" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Delete agent?" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "All agents" })).toBeInTheDocument();
    expect(onLowerChange).not.toHaveBeenCalled();

    await user.pointer({ keys: "[MouseLeft]", target: overlayOf("All agents") });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onLowerChange).toHaveBeenCalledExactlyOnceWith(false);
  });
});

/** A row's "..." menu whose items open a Modal and, from a submenu, a pending-only ConfirmDialog. */
function RowMenu() {
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  return (
    <>
      <Menu>
        <MenuTrigger asChild>
          <button type="button">Support Triage actions</button>
        </MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => setRenameOpen(true)}>Rename</MenuItem>
          <MenuSub>
            <MenuSubTrigger>More</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem destructive onSelect={() => setDeleting(true)}>
                Delete
              </MenuItem>
            </MenuSubContent>
          </MenuSub>
        </MenuContent>
      </Menu>
      <Modal open={renameOpen} onOpenChange={setRenameOpen}>
        <ModalContent size="sm">
          <ModalHeader><ModalTitle>Rename agent</ModalTitle></ModalHeader>
          <ModalFooter>
            <ModalClose>Cancel</ModalClose>
          </ModalFooter>
        </ModalContent>
      </Modal>
      {deleting ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => (next ? undefined : setDeleting(false))}
          tone="destructive"
          title="Delete agent?"
          confirmLabel="Delete agent"
          onConfirm={() => {}}
        />
      ) : null}
    </>
  );
}

describe("Modal opened from a menu item", () => {
  it("hands focus back to the menu trigger, not the row that unmounted with the menu", async () => {
    const user = userEvent.setup();
    render(<RowMenu />);
    const trigger = screen.getByRole("button", { name: "Support Triage actions" });
    await user.click(trigger);
    await user.click(await screen.findByRole("menuitem", { name: "Rename" }));
    expect(await screen.findByRole("dialog", { name: "Rename agent" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("hands focus back to the root trigger after a ConfirmDialog opened from a submenu item", async () => {
    const user = userEvent.setup();
    render(<RowMenu />);
    const trigger = screen.getByRole("button", { name: "Support Triage actions" });
    trigger.focus();
    await user.keyboard("{Enter}");
    await user.keyboard("{ArrowDown}");
    expect(await screen.findByRole("menuitem", { name: "More" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(await screen.findByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("dialog", { name: "Delete agent?" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("Modal hosting other layers", () => {
  // Every Radix layer has to come from one copy of the dismissable-layer and focus-scope
  // packages: two copies keep two layer stacks that cannot see each other.
  it("lets a Popover inside it take presses and keep focus", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
      <Modal defaultOpen>
        <ModalContent>
          <ModalHeader><ModalTitle>Filters</ModalTitle></ModalHeader>
          <ModalBody>
            <Popover>
              <PopoverTrigger>Owner</PopoverTrigger>
              <PopoverContent aria-label="Owner filter">
                <input aria-label="Owner name" />
                <button type="button" onClick={onApply}>
                  Apply
                </button>
              </PopoverContent>
            </Popover>
          </ModalBody>
        </ModalContent>
      </Modal>,
    );
    await user.click(await screen.findByRole("button", { name: "Owner" }));
    const field = await screen.findByRole("textbox", { name: "Owner name" });
    await user.click(field);
    await user.keyboard("ana");
    expect(field).toHaveFocus();
    expect(field).toHaveValue("ana");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog", { name: "Filters" })).toBeInTheDocument();
  });

  it("closes only a Tooltip inside it on Escape, then itself on the next", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Modal defaultOpen onOpenChange={onOpenChange}>
        <ModalContent>
          <ModalHeader><ModalTitle>Share</ModalTitle></ModalHeader>
          <ModalBody>
            <Tooltip label="Copies the link">
              <button type="button">Copy link</button>
            </Tooltip>
          </ModalBody>
        </ModalContent>
      </Modal>,
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Copy link" })).toHaveFocus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Copies the link");

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("tooltip")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Share" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("stays open when a toast over it is acted on, swiped or dismissed", async () => {
    onTestFinished(() => act(() => resetToasts()));
    // The toaster sits outside the dialog, where Radix turns pointer events off for the page.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const onOpenChange = vi.fn();
    const onUndo = vi.fn();
    render(
      <>
        <Modal defaultOpen onOpenChange={onOpenChange}>
          <ModalContent>
            <ModalHeader><ModalTitle>Settings</ModalTitle></ModalHeader>
          </ModalContent>
        </Modal>
        <Toaster />
      </>,
    );
    const toastNamed = (text: string) => screen.getByText(text).closest("li") as HTMLElement;

    act(() => {
      toast.success("Member removed", { duration: null, actions: [{ label: "Undo", onClick: onUndo }] });
    });
    await user.click(within(toastNamed("Member removed")).getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);

    act(() => {
      toast("Settings saved", { duration: null });
    });
    const saved = toastNamed("Settings saved");
    await user.pointer([
      { keys: "[MouseLeft>]", target: saved, coords: { clientX: 10, clientY: 10 } },
      { target: saved, coords: { clientX: 10, clientY: 90 } },
      { keys: "[/MouseLeft]", target: saved },
    ]);
    expect(saved).toHaveAttribute("data-removed", "true");

    act(() => {
      toast("Invite sent", { duration: null });
    });
    await user.click(within(toastNamed("Invite sent")).getByRole("button", { name: "Dismiss notification" }));
    expect(toastNamed("Invite sent")).toHaveAttribute("data-removed", "true");

    expect(screen.getByRole("dialog", { name: "Settings" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
