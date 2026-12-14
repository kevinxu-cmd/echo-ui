// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createRef, useState } from "react";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuSwitchItem,
  MenuTrigger,
} from "./menu";

describe("Menu", () => {
  it("hands focus back without a ring when the mouse opened it, even if Escape closed it", async () => {
    const user = userEvent.setup();
    render(
      <Menu>
        <MenuTrigger asChild><button>Open</button></MenuTrigger>
        <MenuContent>
          <MenuItem>Settings</MenuItem>
        </MenuContent>
      </Menu>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    const focus = vi.spyOn(trigger, "focus");

    await user.click(trigger);
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    expect(focus).toHaveBeenLastCalledWith({ focusVisible: false });

    // Opened from the keyboard, the return keeps the browser's ring.
    focus.mockClear();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    expect(trigger).toHaveFocus();
    expect(focus).not.toHaveBeenCalledWith({ focusVisible: false });
  });

  it("leaves focus in the field a mouse-opened non-modal menu was dismissed into", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Menu modal={false}>
          <MenuTrigger asChild><button>Open</button></MenuTrigger>
          <MenuContent>
            <MenuItem>Settings</MenuItem>
          </MenuContent>
        </Menu>
        <input aria-label="Name" />
      </>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    const field = screen.getByRole("textbox", { name: "Name" });

    await user.click(trigger);
    await screen.findByRole("menu");
    await user.click(field);
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(field).toHaveFocus();

    // Radix's outside-interaction bookkeeping was reset: a keyboard open + Escape returns focus.
    trigger.focus();
    await user.keyboard("{Enter}");
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("does not pull focus back to the trigger after a right-click outside a modal menu", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(
      <>
        <Menu>
          <MenuTrigger asChild><button>Open</button></MenuTrigger>
          <MenuContent>
            <MenuItem>Settings</MenuItem>
          </MenuContent>
        </Menu>
        <p>Elsewhere</p>
      </>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });

    await user.click(trigger);
    await screen.findByRole("menu");
    await user.pointer({ keys: "[MouseRight]", target: screen.getByText("Elsewhere") });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trigger).not.toHaveFocus();
  });

  it("fires onSelect and closes; Escape returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <Menu>
        <MenuTrigger asChild><button>Open</button></MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={onSelect}>Settings</MenuItem>
        </MenuContent>
      </Menu>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(await screen.findByRole("menuitem", { name: /Settings/ }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });
});

function ToggleMenu() {
  const [picked, setPicked] = useState<string[]>([]);
  const [mine, setMine] = useState(false);
  const toggle = (name: string) =>
    setPicked((prev) => (prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]));
  return (
    <Menu>
      <MenuTrigger asChild><button>Open</button></MenuTrigger>
      <MenuContent>
        {["Failed", "Rejected"].map((name) => (
          <MenuCheckboxItem key={name} checked={picked.includes(name)} onCheckedChange={() => toggle(name)}>
            {name}
          </MenuCheckboxItem>
        ))}
        <MenuSwitchItem checked={mine} onCheckedChange={(next) => setMine(next === true)}>
          Owned by me
        </MenuSwitchItem>
      </MenuContent>
    </Menu>
  );
}

describe("Menu toggle rows", () => {
  it("ticks, unticks and flips several rows in one visit without closing the menu", async () => {
    const user = userEvent.setup();
    render(<ToggleMenu />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    const row = (name: string) => screen.getByRole("menuitemcheckbox", { name });

    await user.click(await screen.findByRole("menuitemcheckbox", { name: "Failed" }));
    await user.click(row("Rejected"));
    await user.click(row("Rejected"));
    await user.click(row("Owned by me"));

    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(row("Failed")).toHaveAttribute("aria-checked", "true");
    expect(row("Rejected")).toHaveAttribute("aria-checked", "false");
    expect(row("Owned by me")).toHaveAttribute("aria-checked", "true");
  });
});

function MoveMenu({ onMove, disabled = false }: { onMove: (id: string) => void; disabled?: boolean }) {
  return (
    <Menu>
      <MenuTrigger asChild><button>Actions</button></MenuTrigger>
      <MenuContent>
        <MenuItem>Preview</MenuItem>
        <MenuSub>
          <MenuSubTrigger disabled={disabled}>Move to</MenuSubTrigger>
          <MenuSubContent>
            <MenuRadioGroup value="inbox">
              {["inbox", "archive"].map((id) => (
                <MenuRadioItem key={id} value={id} truncate={false} onSelect={() => onMove(id)}>
                  {id}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
      </MenuContent>
    </Menu>
  );
}

describe("Menu submenu", () => {
  it("opens with ArrowRight, closes with ArrowLeft, and a pick closes the whole menu", async () => {
    const user = userEvent.setup();
    const onMove = vi.fn();
    render(<MoveMenu onMove={onMove} />);
    await user.click(screen.getByRole("button", { name: "Actions" }));
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(await screen.findByRole("menuitem", { name: "Move to" })).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    const current = await screen.findByRole("menuitemradio", { name: "inbox" });
    expect(current).toHaveAttribute("aria-checked", "true");
    await user.keyboard("{ArrowLeft}");
    expect(screen.queryByRole("menuitemradio", { name: "inbox" })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Move to" })).toHaveFocus();

    await user.keyboard("{ArrowRight}");
    await user.click(await screen.findByRole("menuitemradio", { name: "archive" }));
    expect(onMove).toHaveBeenCalledWith("archive");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("does not open a disabled submenu", async () => {
    const user = userEvent.setup();
    render(<MoveMenu onMove={vi.fn()} disabled />);
    await user.click(screen.getByRole("button", { name: "Actions" }));
    const trigger = await screen.findByRole("menuitem", { name: "Move to" });
    expect(trigger).toHaveAttribute("aria-disabled", "true");
    await user.hover(trigger);
    await user.click(trigger);
    expect(screen.queryByRole("menuitemradio")).not.toBeInTheDocument();
  });
});

describe("Menu anchored at a point", () => {
  // The recipe the dataroom right-click panel migrates to: a controlled menu
  // whose trigger is a zero-size box at the pointer. The box has no text, so
  // the panel drops Radix's aria-labelledby (pointing at it) for its own label.
  function PointMenu({ onSelect, onClose }: { onSelect: () => void; onClose: () => void }) {
    return (
      <Menu open onOpenChange={(open) => { if (!open) onClose(); }}>
        <MenuTrigger asChild>
          <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: 120, top: 80 }} />
        </MenuTrigger>
        <MenuContent align="start" sideOffset={0} aria-label="Resource actions" aria-labelledby={undefined}>
          <MenuItem onSelect={onSelect}>Download</MenuItem>
        </MenuContent>
      </Menu>
    );
  }

  it("opens without a click, takes focus, and closes on pick or Escape", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const { unmount } = render(<PointMenu onSelect={onSelect} onClose={onClose} />);
    expect(await screen.findByRole("menu", { name: "Resource actions" })).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Download" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
    unmount();

    const onEscape = vi.fn();
    render(<PointMenu onSelect={vi.fn()} onClose={onEscape} />);
    await screen.findByRole("menu", { name: "Resource actions" });
    await user.keyboard("{Escape}");
    expect(onEscape).toHaveBeenCalledOnce();
  });
});

describe("Menu refs", () => {
  it("hands callers the rendered row and panel", async () => {
    const item = createRef<HTMLDivElement>();
    const panel = createRef<HTMLDivElement>();
    render(
      <Menu defaultOpen>
        <MenuTrigger asChild><button>Open</button></MenuTrigger>
        <MenuContent ref={panel}>
          <MenuItem ref={item}>Rename</MenuItem>
        </MenuContent>
      </Menu>,
    );
    expect(await screen.findByRole("menuitem", { name: "Rename" })).toBe(item.current);
    expect(screen.getByRole("menu")).toBe(panel.current);
  });
});
