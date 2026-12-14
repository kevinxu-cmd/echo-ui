import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { MenuItem } from "~/components/ui/molecules/menu";
import { ContextMenu } from "~/components/ui/molecules/context-menu";

function renderMenu(onClose = vi.fn(), onSelect = vi.fn()) {
  render(
    <ContextMenu point={{ x: 10, y: 10 }} onClose={onClose} label="Resource actions">
      <MenuItem onSelect={onSelect}>Preview</MenuItem>
      <MenuItem>Delete</MenuItem>
    </ContextMenu>,
  );
  return { onClose, onSelect };
}

describe("ContextMenu", () => {
  it("is a named menu even though its trigger has no text", async () => {
    renderMenu();
    expect(await screen.findByRole("menu", { name: "Resource actions" })).toBeInTheDocument();
  });

  it("closes on Escape", async () => {
    const { onClose } = renderMenu();
    await screen.findByRole("menu");
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("is keyboard-operable: arrows move between rows and Enter picks one", async () => {
    const { onClose, onSelect } = renderMenu();
    await screen.findByRole("menu");
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(screen.getByRole("menuitem", { name: "Preview" })).toHaveFocus());
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
  });

  /** Whether each contextmenu event reached the window still allowed to open the browser's menu. */
  function watchContextMenus() {
    const browserMenuOpened: boolean[] = [];
    const onContextMenu = (event: MouseEvent) => browserMenuOpened.push(!event.defaultPrevented);
    window.addEventListener("contextmenu", onContextMenu);
    onTestFinished(() => window.removeEventListener("contextmenu", onContextMenu));
    return browserMenuOpened;
  }

  it("closes on a click or a right-click outside, and the right-click opens no browser menu", async () => {
    // The open menu turns pointer events off for the page, as Radix does for a modal menu.
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const browserMenuOpened = watchContextMenus();
    const { onClose } = renderMenu();
    await screen.findByRole("menu");
    await user.pointer({ keys: "[MouseRight]", target: document.body });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(browserMenuOpened).toEqual([false]);

    cleanup();
    const second = renderMenu();
    await screen.findByRole("menu");
    await user.pointer({ keys: "[MouseLeft]", target: document.body });
    expect(second.onClose).toHaveBeenCalledTimes(1);
  });

  it("stays open, with no browser menu over it, on a right-click on the menu itself", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const browserMenuOpened = watchContextMenus();
    const { onClose, onSelect } = renderMenu();
    await user.pointer({ keys: "[MouseRight]", target: await screen.findByRole("menu") });
    expect(browserMenuOpened).toEqual([false]);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("moves to the card a second right-click lands on", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const browserMenuOpened = watchContextMenus();
    function Grid() {
      const [menu, setMenu] = useState<{ name: string; x: number } | null>(null);
      const open = (name: string, x: number) => (event: { preventDefault: () => void }) => {
        event.preventDefault();
        setMenu({ name, x });
      };
      return (
        <>
          <div role="button" tabIndex={0} onContextMenu={open("Q3 memo", 10)}>
            Q3 memo
          </div>
          <div role="button" tabIndex={0} onContextMenu={open("Pricing model", 300)}>
            Pricing model
          </div>
          {menu && (
            <ContextMenu key={menu.x} point={{ x: menu.x, y: 10 }} onClose={() => setMenu(null)} label="Resource actions">
              <MenuItem>Preview {menu.name}</MenuItem>
            </ContextMenu>
          )}
        </>
      );
    }
    render(<Grid />);
    await user.pointer({ keys: "[MouseRight]", target: screen.getByRole("button", { name: "Q3 memo" }) });
    expect(await screen.findByRole("menuitem", { name: "Preview Q3 memo" })).toBeInTheDocument();

    await user.pointer({ keys: "[MouseRight]", target: screen.getByRole("button", { name: "Pricing model", hidden: true }) });
    expect(await screen.findByRole("menuitem", { name: "Preview Pricing model" })).toBeInTheDocument();
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    expect(browserMenuOpened).toEqual([false, false]);
  });

  it("hands focus back to the card that was right-clicked", async () => {
    function Grid() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <div role="button" tabIndex={0} onContextMenu={(event) => { event.preventDefault(); setOpen(true); }}>
            Q3 memo
          </div>
          {open && (
            <ContextMenu point={{ x: 10, y: 10 }} onClose={() => setOpen(false)} label="Resource actions">
              <MenuItem>Preview</MenuItem>
            </ContextMenu>
          )}
        </>
      );
    }
    render(<Grid />);
    const card = screen.getByRole("button", { name: "Q3 memo" });
    card.focus();
    await userEvent.pointer({ keys: "[MouseRight]", target: card });
    await screen.findByRole("menu");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    await waitFor(() => expect(card).toHaveFocus());
  });
});
