// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createRoutesStub } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppSidebar } from "./app-sidebar";
import { getPrioritySnapshot, resetPriority, setPriorityPayload } from "~/lib/priority-store";
import { emptySearchResponse } from "~/lib/search-model";
import { openGlobalSearch, resetGlobalSearch } from "~/lib/search-overlay-store";
import { clearNavOrderForTests } from "~/lib/nav-order-store";
import { clearPanelLayoutForTests } from "~/lib/panel-layout-store";
import { NAV_ORDER_STORAGE_KEY, serializeNavLayout, type NavLayout } from "~/lib/nav-order";
import type { PriorityItem } from "~/lib/priority-types";

vi.mock("~/hooks/use-global-search", () => ({
  useGlobalSearch: (opts: { initialFacet: string }) => ({
    query: "",
    setQuery: () => {},
    facet: opts.initialFacet,
    setFacet: () => {},
    sort: "popular",
    setSort: () => {},
    response: emptySearchResponse(""),
    loading: false,
    zeroQuery: true,
  }),
}));

function itemFixture(id = "run:r1"): PriorityItem {
  return {
    id,
    group: "workflow",
    kind: "waiting",
    title: "Support Escalation",
    href: `/workflow-library/wf-1?run=${id}`,
    at: Date.now() - 60_000,
    runId: id,
  };
}

function renderSidebar(children?: React.ReactNode) {
  const logoutAction = vi.fn(async () => Response.json({ ok: true }));
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <AppSidebar sidebarCollapsed={false} onToggleCollapsed={() => {}} user={{}}>
          {children}
        </AppSidebar>
      ),
    },
    { path: "/api/auth/logout", action: logoutAction },
  ]);
  return render(<Stub initialEntries={["/"]} />);
}

function renderSidebarAt(at: string) {
  const Component = () => <AppSidebar sidebarCollapsed={false} onToggleCollapsed={() => {}} user={{}} />;
  const Stub = createRoutesStub([
    { path: "/", Component },
    { path: "/workflow", Component },
    { path: "/agent-library", Component },
    { path: "/agent-library/chat", Component },
    { path: "/agent-library/tool", Component },
    { path: "/api/auth/logout", action: vi.fn(async () => Response.json({ ok: true })) },
  ]);
  return render(<Stub initialEntries={[at]} />);
}

function renderCollapsedSidebar(onToggleCollapsed: () => void) {
  const logoutAction = vi.fn(async () => Response.json({ ok: true }));
  const Stub = createRoutesStub([
    {
      path: "/",
      Component: () => (
        <AppSidebar sidebarCollapsed={true} onToggleCollapsed={onToggleCollapsed} user={{}} />
      ),
    },
    { path: "/api/auth/logout", action: logoutAction },
  ]);
  return render(<Stub initialEntries={["/"]} />);
}

function renderedOrder(): string[] {
  return Array.from(document.querySelectorAll<HTMLElement>(NAV_DESTINATIONS))
    .map((el) => el.textContent?.trim())
    .filter((label): label is string => Boolean(label));
}

const NAV_DESTINATIONS = "nav a[href], nav button[aria-expanded]:not([aria-label])";

function seedNavOrder(layout: NavLayout): void {
  clearNavOrderForTests();
  window.localStorage.setItem(NAV_ORDER_STORAGE_KEY, serializeNavLayout(layout));
}

beforeEach(() => {
  resetPriority();
  clearNavOrderForTests();
  resetGlobalSearch();
});

describe("AppSidebar primary nav", () => {
  it("links each destination at its route", () => {
    renderSidebar();
    const hrefs = Object.fromEntries(
      screen.getAllByRole("link").map((link) => [link.textContent?.trim(), link.getAttribute("href")]),
    );
    expect(hrefs).toEqual({
      Home: "/home",
      Chat: "/chat",
      Runs: "/runs",
      Workflows: "/workflow",
      Dataroom: "/dataroom",
      Connections: "/connections",
    });
    fireEvent.click(screen.getByRole("button", { name: "Audit Logs" }));
    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute("href", "/audit-logs");
    expect(screen.getByRole("link", { name: "Chat logs" })).toHaveAttribute("href", "/audit-logs/chats");
    expect(screen.getByRole("link", { name: "Run logs" })).toHaveAttribute("href", "/audit-logs/workflows");
  });

  describe("the Agents group", () => {
    it("stays collapsed while the reader is elsewhere", () => {
      renderSidebarAt("/workflow");
      expect(screen.getByRole("button", { name: "Agents" })).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("link", { name: "Tool agents" })).not.toBeInTheDocument();
    });

    it("opens onto its two kinds once the reader is inside it", () => {
      renderSidebarAt("/agent-library/tool");
      expect(screen.getByRole("link", { name: "Chat agents" })).toHaveAttribute(
        "href",
        "/agent-library/chat",
      );
      expect(screen.getByRole("link", { name: "Tool agents" })).toHaveAttribute(
        "href",
        "/agent-library/tool",
      );
      expect(screen.getByRole("link", { name: "Tool agents" })).toHaveAttribute("aria-current", "page");
      expect(screen.getByRole("button", { name: "Agents" })).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("button", { name: "Agents" })).not.toHaveAttribute("aria-current");
    });
  });
});

describe("AppSidebar nav reordering", () => {
  it("moves a whole group with the arrow keys on its handle", () => {
    renderSidebar();
    fireEvent.keyDown(screen.getByRole("button", { name: /^Reorder Sources\./ }), {
      key: "ArrowUp",
    });
    expect(renderedOrder()).toEqual([
      "Home",
      "Chat",
      "Runs",
      "Agents",
      "Workflows",
      "Dataroom",
      "Connections",
      "Audit Logs",
    ]);
  });

  it("moves a row within its group with alt and an arrow key", () => {
    renderSidebar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Agents" }), {
      key: "ArrowDown",
      altKey: true,
    });
    expect(renderedOrder().slice(0, 4)).toEqual(["Home", "Chat", "Runs", "Workflows"]);
  });

  it("carries a row into the next group rather than stopping at the boundary", () => {
    renderSidebar();
    const workflows = screen.getByRole("link", { name: "Workflows" });
    fireEvent.keyDown(workflows, { key: "ArrowDown", altKey: true });
    expect(renderedOrder()).toEqual([
      "Home",
      "Chat",
      "Runs",
      "Agents",
      "Workflows",
      "Audit Logs",
      "Dataroom",
      "Connections",
    ]);
    expect(screen.getByRole("link", { name: "Workflows" })).toBe(workflows);
  });

  it("leaves a bare arrow key alone", () => {
    renderSidebar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Agents" }), { key: "ArrowDown" });
    expect(renderedOrder().slice(0, 4)).toEqual(["Home", "Chat", "Runs", "Agents"]);
  });

  it("renders the arrangement a previous session saved", () => {
    seedNavOrder([
      { key: "sources", items: ["Connections", "Dataroom"] },
      { key: "build", items: ["Agents", "Workflows"] },
      { key: "observability", items: ["Audit Logs"] },
    ]);
    renderSidebar();
    expect(renderedOrder()).toEqual([
      "Home",
      "Chat",
      "Runs",
      "Connections",
      "Dataroom",
      "Agents",
      "Workflows",
      "Audit Logs",
    ]);
  });

  it("shows a destination the saved arrangement never saw", () => {
    seedNavOrder([
      { key: "sources", items: ["Connections", "Dataroom"] },
      { key: "build", items: ["Workflows"] },
      { key: "observability", items: ["Audit Logs"] },
    ]);
    renderSidebar();
    expect(renderedOrder()).toContain("Agents");
    expect(renderedOrder().indexOf("Agents")).toBe(renderedOrder().indexOf("Workflows") - 1);
  });

  it("keeps a rearrangement across a remount", () => {
    const first = renderSidebar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Agents" }), {
      key: "ArrowDown",
      altKey: true,
    });
    first.unmount();
    renderSidebar();
    expect(renderedOrder().slice(0, 4)).toEqual(["Home", "Chat", "Runs", "Workflows"]);
  });

  it("stores nothing once a rearrangement lands back on the shipped order", () => {
    renderSidebar();
    const move = (key: string) =>
      fireEvent.keyDown(screen.getByRole("button", { name: "Agents" }), { key, altKey: true });
    move("ArrowDown");
    expect(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY)).not.toBeNull();
    move("ArrowUp");
    expect(renderedOrder().slice(0, 4)).toEqual(["Home", "Chat", "Runs", "Agents"]);
    expect(window.localStorage.getItem(NAV_ORDER_STORAGE_KEY)).toBeNull();
  });
});

describe("AppSidebar priority bell", () => {
  it("opens Priority as a menu over the sidebar, leaving the route's panel in place", async () => {
    const user = userEvent.setup();
    renderSidebar(<p>Route panel</p>);
    const bell = screen.getByRole("button", { name: /priority/i });

    await user.click(bell);
    expect(await screen.findByRole("dialog")).toHaveTextContent("Priority");
    expect(screen.getByText("Route panel")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(getPrioritySnapshot().open).toBe(false);
  });

  it("opens the menu from the collapsed sidebar without expanding it", async () => {
    const user = userEvent.setup();
    const onToggleCollapsed = vi.fn();
    renderCollapsedSidebar(onToggleCollapsed);

    await user.click(screen.getByRole("button", { name: /priority/i }));

    expect(onToggleCollapsed).not.toHaveBeenCalled();
    expect(getPrioritySnapshot().open).toBe(true);
    expect(await screen.findByRole("dialog")).toHaveTextContent("Priority");
  });
});

describe("AppSidebar global search", () => {
  it("opens the global search overlay from the Search item, not the chat manager", async () => {
    const user = userEvent.setup();
    renderSidebar();
    await user.click(screen.getByRole("button", { name: "Search" }));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Search");
    expect(screen.getAllByRole("tab")).toHaveLength(6);
  });

  it.each([
    ["⌘K", { metaKey: true }],
    ["Ctrl+K", { ctrlKey: true }],
  ])("opens the overlay on %s and closes it on a second press", (_, modifier) => {
    renderSidebar();
    fireEvent.keyDown(document, { key: "k", ...modifier });
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Search");
    fireEvent.keyDown(document, { key: "k", ...modifier });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens on a preselected facet when called from outside the component", () => {
    renderSidebar();
    act(() => openGlobalSearch("runs"));
    expect(screen.getByRole("tab", { name: /Workflow runs/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});

describe("AppSidebar logout", () => {
  async function openMenuAndLogout(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: /Signed in/ }));
    await user.click(await screen.findByRole("menuitem", { name: "Log out" }));
  }

  it("submits a hidden native form to /api/auth/logout rather than a fetcher", async () => {
    const user = userEvent.setup();
    const submitSpy = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
    renderSidebar();

    await openMenuAndLogout(user);

    expect(submitSpy).toHaveBeenCalledTimes(1);
    const form = submitSpy.mock.instances[0] as unknown as HTMLFormElement;
    expect(form.tagName).toBe("FORM");
    expect(form.getAttribute("method")).toBe("post");
    expect(form.getAttribute("action")).toBe("/api/auth/logout");

    submitSpy.mockRestore();
  });

  it("clears the priority store as belt-and-braces before submitting", async () => {
    setPriorityPayload({ items: [itemFixture()], workflowStatuses: {} });
    const user = userEvent.setup();
    vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
    renderSidebar();
    expect(getPrioritySnapshot().items).toHaveLength(1);

    await openMenuAndLogout(user);

    expect(getPrioritySnapshot().items).toHaveLength(0);
    expect(getPrioritySnapshot().seeded).toBe(false);

    vi.restoreAllMocks();
  });
});

describe("AppSidebar resize", () => {
  beforeEach(() => clearPanelLayoutForTests());

  it("collapses when pushed below 200px and expands back to the kept width from the same edge", () => {
    function Harness() {
      const [collapsed, setCollapsed] = useState(false);
      return <AppSidebar sidebarCollapsed={collapsed} onToggleCollapsed={() => setCollapsed((c) => !c)} user={{}} />;
    }
    const Stub = createRoutesStub([{ path: "/", Component: Harness }]);
    render(<Stub initialEntries={["/"]} />);
    const handle = () => screen.getByRole("separator", { name: "Resize sidebar" });

    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    expect(handle()).toHaveAttribute("aria-valuenow", "204");
    handle().focus();
    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    expect(handle()).toHaveAttribute("aria-valuenow", "48");
    // The same edge stays put, so keyboard focus is not lost by collapsing.
    expect(handle()).toHaveFocus();
    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    expect(handle()).toHaveAttribute("aria-valuenow", "48");

    fireEvent.keyDown(handle(), { key: "ArrowRight" });
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeInTheDocument();
    expect(handle()).toHaveAttribute("aria-valuenow", "204");

    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    fireEvent.doubleClick(handle());
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toBeInTheDocument();
    expect(handle()).toHaveAttribute("aria-valuenow", "236");
  });

  it("resizes from its right edge up to 400px, keeps the width, and keeps the edge on the collapsed rail", () => {
    const { unmount } = renderSidebar();
    const handle = () => screen.getByRole("separator", { name: "Resize sidebar" });
    expect(handle()).toHaveAttribute("aria-valuenow", "236");

    for (let i = 0; i < 20; i += 1) fireEvent.keyDown(handle(), { key: "ArrowRight" });
    expect(handle()).toHaveAttribute("aria-valuenow", "400");
    expect(handle().closest("aside")).toHaveStyle({ width: "400px" });

    unmount();
    const second = renderSidebar();
    expect(handle()).toHaveAttribute("aria-valuenow", "400");
    fireEvent.doubleClick(handle());
    expect(handle()).toHaveAttribute("aria-valuenow", "236");

    second.unmount();
    renderCollapsedSidebar(() => {});
    expect(handle()).toHaveAttribute("aria-valuenow", "48");
    expect(handle().closest("aside")).toHaveStyle({ width: "48px" });
  });
});
