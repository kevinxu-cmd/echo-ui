import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { RunPickerItem, RunTabItem } from "./run-tabs-strip";
import { RunTabsStrip } from "./run-tabs-strip";

const TABS: RunTabItem[] = [
  {
    runId: "r1",
    label: "Run 21",
    sublabel: "2m ago",
    status: "succeeded",
    streaming: false,
  },
  {
    runId: "r2",
    label: "Run 22",
    sublabel: "just now",
    status: "running",
    streaming: true,
  },
  { runId: "r3", label: "Run 20", sublabel: null, status: "failed", streaming: false },
];

const RECENT: RunPickerItem[] = [
  { runId: "r4", label: "Run 23", status: "succeeded" },
  { runId: "r5", label: "Run 24", status: "failed" },
];

function renderStrip(overrides: Partial<Parameters<typeof RunTabsStrip>[0]> = {}) {
  const props = {
    tabs: TABS,
    activeRunId: "r2",
    onActivate: vi.fn(),
    onClose: vi.fn(),
    picker: { recent: RECENT, emptyCopy: "No runs yet for this draft.", onPick: vi.fn() },
    ...overrides,
  };
  const view = render(<RunTabsStrip {...props} />);
  return { ...view, props };
}

function tab(name: RegExp | string) {
  return screen.getByRole("tab", { name });
}

// Focus opens a tab's tooltip, whose positioning and presence settle a tick later; both run
// inside act so those updates land in the test instead of after it.
async function focus(element: HTMLElement) {
  await act(async () => element.focus());
}

async function press(element: HTMLElement, key: string) {
  await act(async () => {
    fireEvent.keyDown(element, { key });
  });
}

describe("RunTabsStrip", () => {

  it("activates a tab on click", () => {
    const { props } = renderStrip();
    fireEvent.click(tab(/Run 21/));
    expect(props.onActivate).toHaveBeenCalledWith("r1");
  });

  it("closes a tab from its x without activating it", () => {
    const { props } = renderStrip();
    fireEvent.click(within(tab(/Run 21/)).getByRole("button", { name: "Close run" }));
    expect(props.onClose).toHaveBeenCalledWith("r1");
    expect(props.onActivate).not.toHaveBeenCalled();
  });

  it("moves and selects with ArrowRight/ArrowLeft, wrapping at the ends", async () => {
    const { props } = renderStrip();
    const active = tab(/Run 22/);
    await focus(active);
    await press(active, "ArrowRight");
    expect(props.onActivate).toHaveBeenCalledWith("r3");
    expect(tab(/Run 20/)).toHaveFocus();

    await press(tab(/Run 20/), "ArrowRight");
    expect(props.onActivate).toHaveBeenCalledWith("r1");
    expect(tab(/Run 21/)).toHaveFocus();

    await press(tab(/Run 21/), "ArrowLeft");
    expect(props.onActivate).toHaveBeenCalledWith("r3");
    expect(tab(/Run 20/)).toHaveFocus();
  });

  it("jumps to the first and last tabs on Home and End", async () => {
    const { props } = renderStrip();
    const active = tab(/Run 22/);
    await focus(active);
    await press(active, "Home");
    expect(props.onActivate).toHaveBeenCalledWith("r1");
    expect(tab(/Run 21/)).toHaveFocus();

    await press(tab(/Run 21/), "End");
    expect(props.onActivate).toHaveBeenCalledWith("r3");
    expect(tab(/Run 20/)).toHaveFocus();
  });

  it("closes the focused tab on Delete and on Backspace", async () => {
    const { props } = renderStrip();
    const active = tab(/Run 22/);
    await focus(active);
    await press(active, "Delete");
    expect(props.onClose).toHaveBeenCalledWith("r2");

    await press(tab(/Run 22/), "Backspace");
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });

  it("moves focus to the neighbor tab after a keyboard close removes the tab", async () => {
    const { props, rerender } = renderStrip();
    const active = tab(/Run 22/);
    await focus(active);
    await press(active, "Delete");
    expect(props.onClose).toHaveBeenCalledWith("r2");

    await act(async () => {
      rerender(
        <RunTabsStrip
          {...props}
          tabs={TABS.filter((t) => t.runId !== "r2")}
          activeRunId="r3"
        />,
      );
    });
    expect(tab(/Run 20/)).toHaveFocus();
  });

  it("does not re-activate the already-active tab when a key lands on it", async () => {
    const { props } = renderStrip();
    const active = tab(/Run 22/);
    await focus(active);
    await press(active, "ArrowRight");
    await press(tab(/Run 20/), "ArrowLeft");
    // Second move returns to r2... via wrap it lands on r2 which is active.
    expect(props.onActivate).toHaveBeenCalledTimes(1);
    expect(props.onActivate).toHaveBeenCalledWith("r3");
  });

  it("opens the picker from the + button and picks a recent run", async () => {
    const user = userEvent.setup();
    const { props } = renderStrip();
    await user.click(screen.getByRole("button", { name: "Open a run" }));
    const menu = await screen.findByRole("menu");
    await user.click(within(menu).getByRole("menuitem", { name: /Run 24/ }));
    expect(props.picker.onPick).toHaveBeenCalledWith("r5");
  });

  it("shows the empty copy when the picker has no recent runs", async () => {
    const user = userEvent.setup();
    renderStrip({
      picker: { recent: [], emptyCopy: "No runs yet for this draft.", onPick: vi.fn() },
    });
    await user.click(screen.getByRole("button", { name: "Open a run" }));
    expect(await screen.findByText("No runs yet for this draft.")).toBeInTheDocument();
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });
});
