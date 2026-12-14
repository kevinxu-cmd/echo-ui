// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, renderHook, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AppSidebar } from "./app-sidebar";
import { resetPinStore, usePinServerSync } from "~/hooks/use-pins";
import { NAV_ORDER_STORAGE_KEY } from "~/lib/nav-order";
import { clearNavOrderForTests } from "~/lib/nav-order-store";
import { resetPriority } from "~/lib/priority-store";

const ROW_HEIGHT = 32;
const HEADER_HEIGHT = 22;
const DIVIDER_HEIGHT = 8;
const GAP = 2;

function renderSidebar() {
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <AppSidebar sidebarCollapsed={false} onToggleCollapsed={() => {}} user={{}} />
      ),
    },
    { path: "/workflow", Component: () => <p>Workflow page</p> },
  ]);
  return render(<Stub initialEntries={["/"]} />);
}

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function heightOf(el: HTMLElement): number {
  if (el.hasAttribute("data-nav-divider")) return DIVIDER_HEIGHT;
  if (!el.hasAttribute("data-nav-row") && el.querySelector("button[aria-label^='Reorder']")) {
    return HEADER_HEIGHT;
  }
  return ROW_HEIGHT;
}

function layOutNav(): { nav: HTMLElement; topOf: (el: HTMLElement) => number } {
  const nav = screen.getByRole("navigation");
  const tops = new Map<HTMLElement, number>();
  let y = 0;
  for (const child of Array.from(nav.children)) {
    const el = child as HTMLElement;
    const height = heightOf(el);
    Object.defineProperty(el, "offsetTop", { value: y, configurable: true });
    Object.defineProperty(el, "offsetHeight", { value: height, configurable: true });
    tops.set(el, y);
    y += height + GAP;
  }
  return { nav, topOf: (el) => tops.get(el) ?? -1 };
}

function rowWrapper(label: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-nav-row="${label}"]`);
  if (!el) throw new Error(`no row wrapper for ${label}`);
  return el;
}

function order(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>("nav a[href], nav button[aria-expanded]:not([aria-label])"))
    .map((link) => link.textContent?.trim())
    .filter((label): label is string => Boolean(label));
}

function drag(handle: HTMLElement, fromY: number, toY: number): void {
  fireEvent.pointerDown(handle, { button: 0, pointerId: 1, clientY: fromY });
  fireEvent.pointerMove(window, { pointerId: 1, clientY: toY });
  fireEvent.pointerUp(window, { pointerId: 1, clientY: toY });
}

beforeEach(() => {
  resetPriority();
  clearNavOrderForTests();
});

afterEach(() => {
  resetPinStore();
});

function divider(groupKey: string): HTMLElement {
  return document.querySelector<HTMLElement>(`[data-nav-divider][data-nav-group="${groupKey}"]`)!;
}

function withPins() {
  renderHook(() =>
    usePinServerSync([{ itemType: "agent", itemId: "a1", title: "Support agent" }]),
  );
}

describe("AppSidebar nav drag", () => {
  it("reorders a row inside its group", () => {
    renderSidebar();
    const { topOf } = layOutNav();
    const agents = rowWrapper("Agents");
    drag(agents, topOf(agents), topOf(agents) + ROW_HEIGHT + GAP);
    expect(order().slice(0, 4)).toEqual(["Home", "Chat", "Runs", "Workflows"]);
  });

  it("carries a row into another group", () => {
    renderSidebar();
    const { topOf } = layOutNav();
    const auditLogs = rowWrapper("Audit Logs");
    drag(auditLogs, topOf(auditLogs), topOf(rowWrapper("Workflows")));
    expect(order()).toEqual([
      "Home",
      "Chat",
      "Runs",
      "Agents",
      "Audit Logs",
      "Workflows",
      "Dataroom",
      "Connections",
    ]);
    expect(screen.getByRole("button", { name: /^Reorder Observability\./ })).toBeInTheDocument();
  });

  it("moves a whole group by its handle", () => {
    renderSidebar();
    const { topOf } = layOutNav();
    const sourcesHeader = screen.getByRole("button", { name: /^Reorder Sources\./ });
    const sourcesDivider = document.querySelectorAll<HTMLElement>("[data-nav-divider]")[2];
    const buildDivider = document.querySelectorAll<HTMLElement>("[data-nav-divider]")[0];
    drag(sourcesHeader, topOf(sourcesDivider), topOf(buildDivider));
    expect(order()).toEqual([
      "Home",
      "Chat",
      "Runs",
      "Dataroom",
      "Connections",
      "Agents",
      "Workflows",
      "Audit Logs",
    ]);
  });

  it.each([
    ["a press that barely moves", (agents: HTMLElement, top: number) => drag(agents, top, top + 3)],
    [
      "a drag that ends where it started",
      (agents: HTMLElement, top: number) => {
        fireEvent.pointerDown(agents, { button: 0, pointerId: 1, clientY: top });
        fireEvent.pointerMove(window, { pointerId: 1, clientY: top + 20 });
        fireEvent.pointerMove(window, { pointerId: 1, clientY: top });
        fireEvent.pointerUp(window, { pointerId: 1, clientY: top });
      },
    ],
    [
      "a drag abandoned with Escape",
      (agents: HTMLElement, top: number) => {
        fireEvent.pointerDown(agents, { button: 0, pointerId: 1, clientY: top });
        fireEvent.pointerMove(window, { pointerId: 1, clientY: top + 34 });
        fireEvent.keyDown(window, { key: "Escape" });
        fireEvent.pointerUp(window, { pointerId: 1, clientY: top + 34 });
      },
    ],
    [
      "a right-button press",
      (agents: HTMLElement, top: number) => {
        fireEvent.pointerDown(agents, { button: 2, pointerId: 1, clientY: top });
        fireEvent.pointerMove(window, { pointerId: 1, clientY: top + 34 });
        fireEvent.pointerUp(window, { pointerId: 1, clientY: top + 34 });
      },
    ],
  ])("leaves the order alone after %s", (_, gesture) => {
    renderSidebar();
    const { topOf } = layOutNav();
    const agents = rowWrapper("Agents");
    gesture(agents, topOf(agents));
    expect(order().slice(0, 4)).toEqual(["Home", "Chat", "Runs", "Agents"]);
  });

  it.each([
    ["the drag ends", (_view: ReturnType<typeof renderSidebar>, y: number) => fireEvent.pointerUp(window, { pointerId: 1, clientY: y })],
    ["the rail unmounts mid-drag", (view: ReturnType<typeof renderSidebar>) => { view.unmount(); }],
  ])("restores the cursor and text selection when %s", (_, finish) => {
    const view = renderSidebar();
    const { topOf } = layOutNav();
    const agents = rowWrapper("Agents");
    fireEvent.pointerDown(agents, { button: 0, pointerId: 1, clientY: topOf(agents) });
    fireEvent.pointerMove(window, { pointerId: 1, clientY: topOf(agents) + 34 });
    expect(document.body.style.cursor).toBe("grabbing");
    finish(view, topOf(agents) + 34);
    expect(document.body.style.cursor).toBe("");
    expect(document.body.style.userSelect).toBe("");
  });

  it("swallows the click that ends a drag", async () => {
    renderSidebar();
    const { topOf } = layOutNav();
    const workflows = rowWrapper("Workflows");
    drag(workflows, topOf(workflows), topOf(workflows) - ROW_HEIGHT - GAP);
    expect(order().slice(0, 5)).toEqual(["Home", "Chat", "Runs", "Workflows", "Agents"]);

    fireEvent.click(rowWrapper("Workflows").querySelector("a")!);
    await settle();
    expect(screen.queryByText("Workflow page")).not.toBeInTheDocument();
  });

  it("lets the click after a drag through", async () => {
    renderSidebar();
    const { topOf } = layOutNav();
    const workflows = rowWrapper("Workflows");
    drag(workflows, topOf(workflows), topOf(workflows) - ROW_HEIGHT - GAP);

    fireEvent.click(rowWrapper("Workflows").querySelector("a")!);
    await settle();
    fireEvent.click(rowWrapper("Workflows").querySelector("a")!);
    expect(await screen.findByText("Workflow page")).toBeInTheDocument();
  });

  it("lets an ordinary click through", async () => {
    renderSidebar();
    layOutNav();
    fireEvent.click(rowWrapper("Workflows").querySelector("a")!);
    expect(await screen.findByText("Workflow page")).toBeInTheDocument();
  });

  it("moves the Pinned group by its handle and remembers where it went", () => {
    withPins();
    renderSidebar();
    const { topOf } = layOutNav();
    drag(screen.getByRole("button", { name: /^Reorder Pinned\./ }), topOf(divider("pinned")), topOf(divider("build")));
    expect(order()).toEqual([
      "Home",
      "Chat",
      "Runs",
      "Support agent",
      "Agents",
      "Workflows",
      "Audit Logs",
      "Dataroom",
      "Connections",
    ]);
    const saved = JSON.parse(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY)!);
    expect(saved.groups.map((group: { key: string }) => group.key)).toEqual([
      "work",
      "pinned",
      "build",
      "observability",
      "sources",
    ]);
  });

  it("keeps nav rows out of Pinned and pins out of the nav", () => {
    withPins();
    renderSidebar();
    const { topOf } = layOutNav();
    const connections = rowWrapper("Connections");
    const pin = screen.getByRole("link", { name: "Support agent" });

    drag(connections, topOf(connections), topOf(connections) + 3 * (ROW_HEIGHT + GAP));
    fireEvent.keyDown(connections, { key: "ArrowDown", altKey: true });
    drag(pin, 400, 0);

    expect(order().slice(-3)).toEqual(["Dataroom", "Connections", "Support agent"]);
    expect(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY)).toBeNull();
  });
});

