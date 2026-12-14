// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { resetToasts } from "~/lib/toast-store";
import { HoverCard } from "./molecules/hover-card";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./molecules/menu";
import { Popover, PopoverContent, PopoverTrigger } from "./molecules/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./molecules/select";
import { Tooltip } from "./molecules/tooltip";
import { Modal, ModalContent, ModalHeader, ModalTitle } from "./organisms/modal";
import { Toaster, toast } from "./organisms/toaster";

/**
 * In element fullscreen (the workflow canvas) the browser paints only the fullscreen element, so
 * an overlay portalled to <body> exists but is never seen. jsdom has no Fullscreen API; this
 * reports `stage` as the fullscreen element and announces the change the way a browser does.
 */
function enterFullscreen(stage: HTMLElement) {
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => stage });
  act(() => void document.dispatchEvent(new Event("fullscreenchange")));
}

afterEach(() => {
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => null });
  act(() => resetToasts());
});

function Stage() {
  return (
    <div data-testid="stage">
      <Tooltip label="Fit the graph to the screen">
        <button type="button">Fit</button>
      </Tooltip>
      <Menu>
        <MenuTrigger>Node actions</MenuTrigger>
        <MenuContent>
          <MenuItem>Duplicate</MenuItem>
        </MenuContent>
      </Menu>
      <Popover>
        <PopoverTrigger>Zoom</PopoverTrigger>
        <PopoverContent aria-label="Zoom level">100%</PopoverContent>
      </Popover>
      <Select>
        <SelectTrigger aria-label="Edge style">
          <SelectValue placeholder="Curved" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="curved">Curved</SelectItem>
          <SelectItem value="straight">Straight</SelectItem>
        </SelectContent>
      </Select>
      <HoverCard content="Runs every weekday at 09:00">
        <button type="button">Schedule</button>
      </HoverCard>
    </div>
  );
}

describe("overlays while an element is fullscreen", () => {
  it("portal into the fullscreen element, so they are painted", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Stage />
        <Toaster />
      </>,
    );
    const stage = screen.getByTestId("stage");
    enterFullscreen(stage);

    await user.hover(screen.getByRole("button", { name: "Fit" }));
    expect(stage).toContainElement(await screen.findByRole("tooltip"));
    await user.unhover(screen.getByRole("button", { name: "Fit" }));

    await user.click(screen.getByRole("button", { name: "Node actions" }));
    expect(stage).toContainElement(await screen.findByRole("menu"));
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("button", { name: "Zoom" }));
    expect(stage).toContainElement(await screen.findByRole("dialog", { name: "Zoom level" }));
    await user.keyboard("{Escape}");

    await user.click(screen.getByRole("combobox", { name: "Edge style" }));
    expect(stage).toContainElement(await screen.findByRole("listbox"));
    await user.keyboard("{Escape}");

    await user.hover(screen.getByRole("button", { name: "Schedule" }));
    expect(stage).toContainElement(await screen.findByText("Runs every weekday at 09:00"));

    act(() => void toast("Draft saved", { duration: null }));
    expect(stage).toContainElement(screen.getByText("Draft saved"));
  });

  it("puts a dialog inside the fullscreen element, and back on <body> once it exits", async () => {
    const stageEl = document.createElement("div");
    document.body.append(stageEl);
    enterFullscreen(stageEl);
    const { rerender } = render(
      <Modal open>
        <ModalContent>
          <ModalHeader><ModalTitle>Run with a file</ModalTitle></ModalHeader>
        </ModalContent>
      </Modal>,
    );
    expect(stageEl).toContainElement(await screen.findByRole("dialog", { name: "Run with a file" }));

    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => null });
    act(() => void document.dispatchEvent(new Event("fullscreenchange")));
    rerender(
      <Modal open>
        <ModalContent>
          <ModalHeader><ModalTitle>Run with a file</ModalTitle></ModalHeader>
        </ModalContent>
      </Modal>,
    );
    await waitFor(() => expect(stageEl).not.toContainElement(screen.getByRole("dialog", { name: "Run with a file" })));
    stageEl.remove();
  });
});
