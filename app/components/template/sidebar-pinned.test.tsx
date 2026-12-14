// @vitest-environment jsdom
import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { createRoutesStub, MemoryRouter, useRouteLoaderData } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import { resetPinStore, usePinServerSync } from "~/hooks/use-pins";
import type { PinLabel } from "~/lib/pin-types";

import {
  isActivePin,
  SidebarPinnedList,
  useSidebarPins,
  visiblePins,
} from "./sidebar-pinned";

const PINS: PinLabel[] = [
  { itemType: "agent", itemId: "a1", title: "Support agent" },
  { itemType: "chat", itemId: "c1", title: "Refund chat" },
  { itemType: "workflow", itemId: "w1", title: "Nightly sync" },
];

function renderList(pins: PinLabel[], activePath = "/") {
  const onUnpin = vi.fn();
  render(
    <MemoryRouter>
      <SidebarPinnedList pins={pins} activePath={activePath} onUnpin={onUnpin} />
    </MemoryRouter>,
  );
  return onUnpin;
}

afterEach(() => {
  resetPinStore();
});

describe("SidebarPinnedList", () => {
  it("lists every type in pin order, links each row, marks the open item and unpins", () => {
    const onUnpin = renderList(PINS, "/workflow/w1/runs");

    const links = within(screen.getByRole("region", { name: "Pinned" })).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Support agent", "/agent-library/a1"],
      ["Refund chat", "/chat/c1"],
      ["Nightly sync", "/workflow/w1"],
    ]);
    expect(links.map((link) => link.getAttribute("aria-current"))).toEqual([null, null, "page"]);

    fireEvent.click(screen.getByRole("button", { name: "Unpin Refund chat" }));
    expect(onUnpin).toHaveBeenCalledWith(PINS[1]);
  });
});

describe("helpers", () => {
  it("visiblePins hides local unpins, appends local pins once, and keeps types apart", () => {
    const rows = visiblePins(
      [...PINS.slice(0, 2), { itemType: "agent", itemId: "c1", title: "Same id" }],
      [
        { itemType: "chat", itemId: "c1", title: "Refund chat" },
        { itemType: "workflow", itemId: "w9", title: "New flow" },
      ],
      (itemType, itemId) => !(itemType === "agent" && itemId === "a1"),
    );

    expect(rows.map((row) => `${row.itemType}:${row.itemId}`)).toEqual([
      "chat:c1",
      "agent:c1",
      "workflow:w9",
    ]);
  });

  it("isActivePin matches the item page and sub-pages, not a longer id", () => {
    expect(isActivePin("/agent-library/a1", "/agent-library/a1")).toBe(true);
    expect(isActivePin("/workflow/w1/runs", "/workflow/w1")).toBe(true);
    expect(isActivePin("/chat/abcd", "/chat/abc")).toBe(false);
  });
});

describe("useSidebarPins when the root answer is missing", () => {
  function Page() {
    usePinServerSync(useRouteLoaderData<{ pins: PinLabel[] | null }>("root")?.pins);
    return <SidebarPinnedList {...useSidebarPins()} />;
  }

  function renderWithRootPins(answers: (PinLabel[] | null)[]) {
    const loader = vi.fn(() => ({ pins: answers.length > 1 ? answers.shift() : answers[0] }));
    const Stub = createRoutesStub([
      { id: "root", path: "/", loader, HydrateFallback: () => null, Component: Page },
    ]);
    render(<Stub initialEntries={["/"]} />);
    return loader;
  }

  it("keeps showing the last good pins", async () => {
    renderHook(() => usePinServerSync(PINS));

    const loader = renderWithRootPins([null]);

    expect(await screen.findByRole("link", { name: "Support agent" })).toBeTruthy();
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
  });

  it("retries once and picks up the pins the retry returns", async () => {
    const loader = renderWithRootPins([null, PINS]);

    expect(await screen.findByRole("link", { name: "Refund chat" })).toBeTruthy();
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
  });
});
