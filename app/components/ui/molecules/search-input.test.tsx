import { createRef, useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Modal, ModalBody, ModalContent, ModalHeader, ModalTitle } from "../organisms/modal";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./menu";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { SearchInput } from "./search-input";

describe("SearchInput", () => {
  afterEach(() => vi.useRealTimers());

  it("is a named searchbox, falling back to a translated 'Search'", () => {
    render(
      <>
        <SearchInput aria-label="Search agents" />
        <SearchInput />
      </>,
    );
    expect(screen.getByRole("searchbox", { name: "Search agents" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search" })).toBeInTheDocument();
  });

  it("offers a translated clear button only once there is a query, and clearing refocuses the field", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<SearchInput aria-label="Search runs" onValueChange={onValueChange} />);
    const box = screen.getByRole("searchbox", { name: "Search runs" });
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();

    await user.type(box, "refund");
    expect(onValueChange).toHaveBeenLastCalledWith("refund");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(onValueChange).toHaveBeenLastCalledWith("");
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
  });

  it("clears on Escape and claims the key, but lets Escape through when already empty", async () => {
    const user = userEvent.setup();
    const seen: boolean[] = [];
    const onWindowKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") seen.push(event.defaultPrevented);
    };
    window.addEventListener("keydown", onWindowKey);
    render(<SearchInput aria-label="Search runs" defaultValue="refund" />);
    const box = screen.getByRole("searchbox", { name: "Search runs" });
    await user.click(box);

    await user.keyboard("{Escape}");
    expect(box).toHaveValue("");
    await user.keyboard("{Escape}");
    window.removeEventListener("keydown", onWindowKey);
    expect(seen).toEqual([true, false]);
  });

  it("clears on Escape inside a dialog and keeps it open, then closes it on the next Escape", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Modal defaultOpen onOpenChange={onOpenChange}>
        <ModalContent>
          <ModalHeader><ModalTitle>Settings</ModalTitle></ModalHeader>
          <ModalBody>
            <SearchInput aria-label="Search settings" />
          </ModalBody>
        </ModalContent>
      </Modal>,
    );
    const box = screen.getByRole("searchbox", { name: "Search settings" });
    await user.click(box);
    await user.keyboard("team{Escape}");
    expect(box).toHaveValue("");
    expect(box).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("clears on Escape inside a popover or a menu before either closes", async () => {
    const user = userEvent.setup();
    render(
      <Popover defaultOpen>
        <PopoverTrigger>Icon</PopoverTrigger>
        <PopoverContent>
          <SearchInput aria-label="Search icons" defaultValue="cat" />
        </PopoverContent>
      </Popover>,
    );
    const icons = screen.getByRole("searchbox", { name: "Search icons" });
    await user.click(icons);
    await user.keyboard("{Escape}");
    expect(icons).toHaveValue("");
    expect(icons).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("searchbox", { name: "Search icons" })).not.toBeInTheDocument());

    render(
      <Menu defaultOpen>
        <MenuTrigger>Agent</MenuTrigger>
        <MenuContent>
          <SearchInput aria-label="Search agents" defaultValue="sup" />
          <MenuItem>Support Triage</MenuItem>
        </MenuContent>
      </Menu>,
    );
    const agents = screen.getByRole("searchbox", { name: "Search agents" });
    act(() => agents.focus());
    await user.keyboard("{Escape}");
    expect(agents).toHaveValue("");
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("follows a controlled value, including a reset from outside", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [q, setQ] = useState("");
      return (
        <>
          <SearchInput aria-label="Search members" value={q} onValueChange={setQ} />
          <output>{q}</output>
          <button type="button" onClick={() => setQ("")}>
            Reset
          </button>
        </>
      );
    }
    render(<Controlled />);
    const box = screen.getByRole("searchbox", { name: "Search members" });
    await user.type(box, "ana");
    expect(screen.getByRole("status")).toHaveTextContent("ana");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(box).toHaveValue("");
  });

  /** A parent whose value lands later, as a URL-driven filter bar's does once its loader returns. */
  function SlowParent({ onReport }: { onReport?: (q: string) => void }) {
    const [q, setQ] = useState("");
    return (
      <>
        <SearchInput
          aria-label="Filter runs"
          value={q}
          debounce={100}
          onValueChange={(next) => {
            onReport?.(next);
            setTimeout(() => setQ(next), 150);
          }}
        />
        <button type="button" onClick={() => setTimeout(() => setQ(""), 150)}>
          Clear filters
        </button>
      </>
    );
  }

  it("keeps typing that happened while an earlier debounced query was still landing", () => {
    vi.useFakeTimers();
    render(<SlowParent />);
    const box = screen.getByRole("searchbox", { name: "Filter runs" });
    const type = (text: string) => fireEvent.change(box, { target: { value: (box as HTMLInputElement).value + text } });

    type("a");
    type("b");
    act(() => vi.advanceTimersByTime(130)); // "ab" reported at 100ms, lands at 250ms
    type("c");
    act(() => vi.advanceTimersByTime(140)); // "ab" lands here, after "c" was typed
    expect(box).toHaveValue("abc");
    type("d");
    act(() => vi.advanceTimersByTime(600));
    expect(box).toHaveValue("abcd");
  });

  it("still takes a reset from outside that lands while it is controlled and debounced", () => {
    vi.useFakeTimers();
    const onReport = vi.fn();
    render(<SlowParent onReport={onReport} />);
    const box = screen.getByRole("searchbox", { name: "Filter runs" });
    fireEvent.change(box, { target: { value: "refund" } });
    act(() => vi.advanceTimersByTime(400));
    expect(onReport).toHaveBeenLastCalledWith("refund");
    expect(box).toHaveValue("refund");

    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    act(() => vi.advanceTimersByTime(200));
    expect(box).toHaveValue("");
  });

  it("waits for a quiet moment before reporting when debounced, but clears at once", () => {
    vi.useFakeTimers();
    const onValueChange = vi.fn();
    render(<SearchInput aria-label="Search runs" debounce={300} onValueChange={onValueChange} />);
    const box = screen.getByRole("searchbox", { name: "Search runs" });

    fireEvent.change(box, { target: { value: "re" } });
    fireEvent.change(box, { target: { value: "refund" } });
    act(() => vi.advanceTimersByTime(299));
    expect(onValueChange).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("refund");

    fireEvent.change(box, { target: { value: "refunds" } });
    fireEvent.keyDown(box, { key: "Escape" });
    expect(onValueChange).toHaveBeenLastCalledWith("");
    act(() => vi.advanceTimersByTime(300));
    expect(onValueChange).toHaveBeenCalledTimes(2);
  });

  it("forwards its ref and its other props to the input", () => {
    const ref = createRef<HTMLInputElement>();
    render(<SearchInput ref={ref} aria-label="Search" name="q" placeholder="Search workflows…" />);
    const box = screen.getByRole("searchbox", { name: "Search" });
    expect(ref.current).toBe(box);
    expect(box).toHaveAttribute("name", "q");
    expect(box).toHaveAttribute("placeholder", "Search workflows…");
  });
});
