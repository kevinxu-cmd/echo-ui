import { URLSearchParams as NodeURLSearchParams } from "node:url";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Bot } from "lucide-react";
import { createRoutesStub, useLoaderData } from "react-router";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { clearPanelLayoutForTests } from "~/lib/panel-layout-store";

import { WorkflowPaletteSidebar } from "./palette-sidebar";
import type { PaletteAgentOption } from "./palette-my-agents";

// A fetcher submits its fields as a URLSearchParams body, which Node's Request only takes from
// its own class, not jsdom's.
const JsdomURLSearchParams = globalThis.URLSearchParams;
beforeAll(() => {
  globalThis.URLSearchParams = NodeURLSearchParams as unknown as typeof URLSearchParams;
});
afterAll(() => {
  globalThis.URLSearchParams = JsdomURLSearchParams;
});

const drafter = (id: string, publishedAt: number, extra: Partial<PaletteAgentOption> = {}): PaletteAgentOption => ({
  id,
  label: "Booking Advice Drafter",
  description: "Drafts advice from the brief",
  Icon: Bot,
  sourceDraftId: "d-drafter",
  publishedAt,
  ownedByUser: true,
  card: {
    blurb: "Drafts advice from the brief",
    tags: ["tool", "Sales"],
    connectorProviders: [],
    showToolMark: true,
    publishedByName: "Jordan",
    usage: 12,
  },
  ...extra,
});

const AGENTS: PaletteAgentOption[] = [
  // Published from draft versions v4, v1 and v3: the draft's v2 was never published.
  drafter("drafter-v3", Date.UTC(2026, 10, 8, 15, 42), { versionTitle: "v4" }),
  drafter("drafter-v1", Date.UTC(2026, 9, 9, 14, 56), { description: "Old triage prompt", versionTitle: "v1" }),
  drafter("drafter-v2", Date.UTC(2026, 9, 21, 10, 27), { versionTitle: "v3" }),
  { id: "sorter", label: "Mail Sorter", description: "Routes inbound mail", Icon: Bot, sourceDraftId: "d-sorter", publishedAt: 1, ownedByUser: true },
  { id: "shared", label: "Freight Ops", description: "Someone else's", Icon: Bot, sourceDraftId: "d-freight", publishedAt: 1, ownedByUser: false },
  // Someone else's draft: its version titles cannot be read.
  { id: "quote-2", label: "Quote Builder", Icon: Bot, sourceDraftId: "d-quote", publishedAt: Date.UTC(2026, 10, 2, 9, 5), ownedByUser: false },
  { id: "quote-1", label: "Quote Builder", Icon: Bot, sourceDraftId: "d-quote", publishedAt: Date.UTC(2026, 9, 30, 16, 20), ownedByUser: false },
];

function renderPalette({ canvasAgentIds = [] as string[], onAdd = vi.fn(), onDelete = vi.fn(), agentMenu = true } = {}) {
  // What the editor loader would return next: the action removes deleted copies.
  let library = AGENTS;
  const Stub = createRoutesStub([
    {
      path: "/",
      loader: () => library,
      Component: () => (
        <WorkflowPaletteSidebar
          agents={useLoaderData<PaletteAgentOption[]>()}
          canvasAgentIds={canvasAgentIds}
          agentMenu={agentMenu}
          toolAgents={[]}
          hasTrigger={false}
          onAddAtCenter={onAdd}
          onDropItem={() => false}
          collapsed={false}
          onCollapsedChange={() => {}}
        />
      ),
      action: async ({ request }) => {
        const ids = (await request.formData()).getAll("agentId").map(String);
        onDelete(ids);
        library = library.filter((agent) => !ids.includes(agent.id ?? ""));
        return { ok: true, intent: "deleteAgents", deleted: ids, failed: 0 };
      },
    },
  ]);
  const { unmount } = render(<Stub initialEntries={["/"]} />);
  return { onAdd, onDelete, unmount };
}

const rowMenu = (label: string) => screen.findByRole("button", { name: `More actions for ${label}` });
const menuRows = () => screen.getAllByRole("menuitem").map((row) => row.textContent);

afterEach(() => {
  window.localStorage.clear();
  clearPanelLayoutForTests();
});

describe("My Agents with the agent panel menu", () => {
  it("folds versions under one row, numbered by the draft version each came from, gaps included", async () => {
    const user = userEvent.setup();
    renderPalette({ canvasAgentIds: ["drafter-v2"] });
    expect(await screen.findByRole("button", { name: "Add Booking Advice Drafter to the canvas" })).toBeInTheDocument();
    // Single-version agents get no badge or disclosure.
    expect(screen.queryByRole("button", { name: /versions of Mail Sorter/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show 3 versions of Booking Advice Drafter" }));
    const group = screen.getByRole("group", { name: "Versions of Booking Advice Drafter" });
    const rows = within(group).getAllByRole("button");
    expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual([
      "Add Booking Advice Drafter v4 to the canvas",
      "Add Booking Advice Drafter v3 to the canvas",
      "Add Booking Advice Drafter v1 to the canvas",
    ]);
    expect(rows[0]).toHaveTextContent("Newest");
    expect(rows[1]).not.toHaveTextContent("Newest");
    expect(rows[1]).toHaveTextContent("On canvas");
    expect(rows[0]).toHaveTextContent(/2026, \d{1,2}:\d{2} (AM|PM)/);
    // The row's badge names the newest copy's draft version.
    const row = screen.getByRole("button", { name: "Add Booking Advice Drafter to the canvas" }).parentElement!;
    expect(row).toHaveTextContent("v4");
  });

  it("leaves copies unnumbered when their draft cannot be read, and leads with the publish time", async () => {
    const user = userEvent.setup();
    renderPalette();
    const row = (await screen.findByRole("button", { name: "Add Quote Builder to the canvas" })).parentElement!;
    expect(row).not.toHaveTextContent(/v\d/);
    await user.click(screen.getByRole("button", { name: "Show 2 versions of Quote Builder" }));
    const rows = within(screen.getByRole("group", { name: "Versions of Quote Builder" })).getAllByRole("button");
    expect(rows[0].getAttribute("aria-label")).toMatch(/^Add Quote Builder Nov 2, 2026, \d{1,2}:05 (AM|PM) to the canvas$/);
    expect(rows[0]).toHaveTextContent("Newest");
    expect(rows[0]).not.toHaveTextContent(/v\d/);
  });

  it("opens the same menu from the kebab and from a right-click", async () => {
    const user = userEvent.setup();
    const { onAdd } = renderPalette();
    await user.click(await rowMenu("Booking Advice Drafter"));
    await screen.findByRole("menu");
    expect(menuRows()).toEqual(["Add to canvas↵", "Show 3 versions", "Edit agent", "Hide from panel", "Delete…"]);
    expect(screen.getByRole("menuitem", { name: "Edit agent" })).toHaveAttribute("href", "/agent-library/drafter-v3?edit=1");
    expect(screen.getByRole("menuitem", { name: "Edit agent" })).toHaveAttribute("target", "_blank");
    await user.click(screen.getByRole("menuitem", { name: /Add to canvas/ }));
    expect(onAdd).toHaveBeenCalledWith(expect.objectContaining({ kind: "agent", agentId: "drafter-v3" }));

    // Single version: no versions item. Not owned: no Delete.
    await user.pointer({ keys: "[MouseRight]", target: screen.getByRole("button", { name: "Add Mail Sorter to the canvas" }) });
    await screen.findByRole("menu", { name: "More actions for Mail Sorter" });
    expect(menuRows()).toEqual(["Add to canvas↵", "Edit agent", "Hide from panel", "Delete…"]);
    await user.keyboard("{Escape}");
    await user.click(await rowMenu("Freight Ops"));
    await screen.findByRole("menu");
    expect(menuRows()).toEqual(["Add to canvas↵", "Edit agent", "Hide from panel"]);
  });

  it("shows the agent's library card on hover, and closes it when a drag starts", async () => {
    const user = userEvent.setup();
    renderPalette();
    const row = await screen.findByRole("button", { name: "Add Booking Advice Drafter to the canvas" });
    await user.hover(row);
    const card = await screen.findByText("12 runs", undefined, { timeout: 2000 });
    expect(card.closest("[data-radix-popper-content-wrapper]")).toHaveTextContent("Sales");
    fireEvent.pointerDown(row, { pointerType: "mouse", button: 0 });
    await waitFor(() => expect(screen.queryByText("12 runs")).not.toBeInTheDocument());
  });

  it("says Hide versions once a row is open", async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(await screen.findByRole("button", { name: "Show 3 versions of Booking Advice Drafter" }));
    await user.click(await rowMenu("Booking Advice Drafter"));
    await user.click(await screen.findByRole("menuitem", { name: "Hide versions" }));
    expect(screen.queryByRole("group", { name: "Versions of Booking Advice Drafter" })).not.toBeInTheDocument();
  });

  it("opens versions when the search matches only an older one", async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.type(await screen.findByRole("searchbox", { name: "Search nodes and agents" }), "triage");
    const group = await screen.findByRole("group", { name: "Versions of Booking Advice Drafter" });
    expect(within(group).getAllByRole("button")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: "Add Mail Sorter to the canvas" })).not.toBeInTheDocument();
  });

  it("moves a hidden agent into the Hidden section, and Unhide brings it back", async () => {
    const user = userEvent.setup();
    renderPalette();
    await user.click(await rowMenu("Mail Sorter"));
    await user.click(await screen.findByRole("menuitem", { name: "Hide from panel" }));
    expect(screen.queryByRole("button", { name: "Add Mail Sorter to the canvas" })).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem("echo.workflow-palette.hidden-agents") ?? "[]")).toEqual([
      "draft:d-sorter",
    ]);

    const hidden = screen.getByRole("button", { name: /Hidden/ });
    expect(hidden).toHaveAttribute("aria-expanded", "false");
    await user.click(hidden);
    await user.click(screen.getByRole("button", { name: "Unhide Mail Sorter" }));
    expect(await screen.findByRole("button", { name: "Add Mail Sorter to the canvas" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Hidden/ })).not.toBeInTheDocument();
  });

  it("deletes every version from the agent row, warning about nodes on the canvas", async () => {
    const user = userEvent.setup();
    const { onDelete } = renderPalette({ canvasAgentIds: ["drafter-v1"] });
    await user.click(await rowMenu("Booking Advice Drafter"));
    await user.click(await screen.findByRole("menuitem", { name: "Delete…" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete Booking Advice Drafter?" });
    expect(dialog).toHaveTextContent("This deletes all 3 published versions. The draft stays in the Agent Library.");
    expect(dialog).toHaveTextContent("1 node on this canvas uses it.");
    await user.click(within(dialog).getByRole("button", { name: "Delete 3 versions" }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(["drafter-v3", "drafter-v2", "drafter-v1"]));
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Add Booking Advice Drafter to the canvas" })).not.toBeInTheDocument(),
    );
  });

  it("asks this version or all when Delete starts from a version row", async () => {
    const user = userEvent.setup();
    const { onDelete } = renderPalette();
    await user.click(await screen.findByRole("button", { name: "Show 3 versions of Booking Advice Drafter" }));
    const v3 = screen.getByRole("button", { name: "Add Booking Advice Drafter v3 to the canvas" });
    await user.pointer({ keys: "[MouseRight]", target: v3 });
    expect(await screen.findByRole("menu", { name: "More actions for Booking Advice Drafter v3" })).toBeInTheDocument();
    expect(menuRows()).toEqual(["Add to canvas↵", "Edit agent", "Delete…"]);
    await user.click(screen.getByRole("menuitem", { name: "Delete…" }));

    const dialog = await screen.findByRole("dialog", { name: "Delete Booking Advice Drafter?" });
    expect(within(dialog).getByRole("radio", { name: /^Only v3 \(Oct 21, 2026/ })).toBeChecked();
    await user.click(within(dialog).getByRole("radio", { name: "All 3 versions" }));
    expect(within(dialog).getByRole("button", { name: "Delete 3 versions" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("radio", { name: /^Only v3/ }));
    await user.click(within(dialog).getByRole("button", { name: "Delete v3" }));
    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(["drafter-v2"]));
  });

  it("opens the menu from the keyboard with Shift+F10", async () => {
    const user = userEvent.setup();
    renderPalette();
    (await screen.findByRole("button", { name: "Add Mail Sorter to the canvas" })).focus();
    await user.keyboard("{Shift>}{F10}{/Shift}");
    expect(await screen.findByRole("menu", { name: "More actions for Mail Sorter" })).toBeInTheDocument();
  });
});

describe("Palette width", () => {
  const handle = () => screen.getByRole("separator", { name: "Resize palette" });

  it("resizes from its right edge between 200px and 400px and keeps the width", async () => {
    const { unmount } = renderPalette();
    await screen.findByRole("button", { name: "Add Mail Sorter to the canvas" });
    expect(handle()).toHaveAttribute("aria-valuenow", "232");
    for (let i = 0; i < 20; i += 1) fireEvent.keyDown(handle(), { key: "ArrowRight" });
    expect(handle()).toHaveAttribute("aria-valuenow", "400");

    unmount();
    renderPalette();
    await screen.findByRole("button", { name: "Add Mail Sorter to the canvas" });
    expect(handle()).toHaveAttribute("aria-valuenow", "400");
    fireEvent.doubleClick(handle());
    expect(handle()).toHaveAttribute("aria-valuenow", "232");
    for (let i = 0; i < 5; i += 1) fireEvent.keyDown(handle(), { key: "ArrowLeft" });
    expect(handle()).toHaveAttribute("aria-valuenow", "200");
  });

  it("stays fixed with the flag off", async () => {
    renderPalette({ agentMenu: false });
    await screen.findByRole("button", { name: "Add Mail Sorter to the canvas" });
    expect(screen.queryByRole("separator", { name: "Resize palette" })).not.toBeInTheDocument();
  });
});
