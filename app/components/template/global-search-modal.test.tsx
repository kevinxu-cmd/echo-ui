// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createRoutesStub } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/hooks/use-global-search", () => ({ useGlobalSearch: vi.fn() }));

import { useGlobalSearch, type UseGlobalSearch } from "~/hooks/use-global-search";
import {
  emptySearchResponse,
  type SearchResponse,
  type SearchRow,
  type SearchSourceKey,
  type SearchSourceResult,
} from "~/lib/search-model";
import { Modal, ModalContent, ModalTitle } from "~/components/ui/organisms/modal";
import { GlobalSearchModal } from "./global-search-modal";

const mockHook = vi.mocked(useGlobalSearch);

const navigateSpy = vi.fn();
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return { ...actual, useNavigate: () => navigateSpy };
});

function row(kind: SearchSourceKey, id: string, over: Partial<SearchRow> = {}): SearchRow {
  return {
    id,
    kind,
    title: `${kind} ${id}`,
    meta: "meta",
    href: `/${kind}/${id}`,
    glyph: { icon: "", color: null },
    at: Date.now(),
    ...over,
  };
}

function response(over: Partial<Record<SearchSourceKey, SearchSourceResult>>, q = "renewal"): SearchResponse {
  const base = emptySearchResponse(q);
  for (const [key, value] of Object.entries(over)) base.sources[key as SearchSourceKey] = value!;
  return base;
}

type HookOverrides = Partial<UseGlobalSearch>;

const setQuery = vi.fn();
const setFacet = vi.fn();
const setSort = vi.fn();
const clearScope = vi.fn();

function stubHook(over: HookOverrides = {}) {
  const value: UseGlobalSearch = {
    query: "renewal",
    setQuery,
    facet: "all",
    setFacet,
    sort: "recent",
    setSort,
    response: emptySearchResponse("renewal"),
    loading: false,
    zeroQuery: false,
    scope: null,
    clearScope,
    settled: true,
    hasMore: false,
    loadingMore: false,
    loadMore,
    ...over,
  };
  mockHook.mockReturnValue(value);
  return value;
}

const onClose = vi.fn();
const loadMore = vi.fn();

function renderOverlay(props: { open?: boolean; initialFacet?: "all" | SearchSourceKey } = {}) {
  let bump = () => {};
  function Harness() {
    const [, setTick] = useState(0);
    bump = () => setTick((tick) => tick + 1);
    return <GlobalSearchModal open={props.open ?? true} onClose={onClose} initialFacet={props.initialFacet} />;
  }
  const Stub = createRoutesStub([{ path: "/", Component: Harness }]);
  const view = render(<Stub initialEntries={["/"]} />);
  screen.queryByRole("combobox")?.focus();
  return { ...view, rerenderSame: () => act(() => bump()) };
}

beforeEach(() => {
  vi.clearAllMocks();
  stubHook();
});

describe("GlobalSearchModal, chrome", () => {
  it("sums the source totals into the All chip", () => {
    stubHook({
      response: response({
        chats: { rows: [row("chats", "c1")], total: 6, state: "ok" },
        runs: { rows: [row("runs", "r1")], total: 31, state: "ok" },
      }),
    });
    renderOverlay();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "All37",
      "Chats6",
      "Workflow runs31",
      "Agents0",
      "Workflows0",
      "Dataroom0",
    ]);
  });

});

describe("GlobalSearchModal, body", () => {
  it("orders the All view as one mixed list, most recent first", () => {
    stubHook({
      response: response({
        chats: { rows: [row("chats", "c1", { at: 100 })], total: 1, state: "ok" },
        runs: { rows: [row("runs", "r1", { at: 300 })], total: 1, state: "ok" },
        agents: { rows: [row("agents", "a1", { at: 200 })], total: 1, state: "ok" },
      }),
    });
    renderOverlay();
    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.id.split("row:")[1])).toEqual(["runs:r1", "agents:a1", "chats:c1"]);
  });

  it("renders an unavailable source as a dash chip that is still clickable, plus a notice row", async () => {
    stubHook({ response: response({ documents: { rows: [], total: null, state: "unavailable" } }) });
    renderOverlay();
    const chip = screen.getByRole("tab", { name: /Dataroom/ });
    expect(chip).toHaveTextContent("Dataroom-");
    expect(chip).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByText("Dataroom could not be searched. Try again.")).toBeInTheDocument();
    await userEvent.click(chip);
    expect(setFacet).toHaveBeenCalledWith("documents");
  });

  it("renders the empty state with the quoted query", () => {
    stubHook({ response: response({}) });
    renderOverlay();
    expect(screen.getByText('No results for "renewal"')).toBeInTheDocument();
  });

  it("navigates and closes on a row click", async () => {
    stubHook({
      response: response({ chats: { rows: [row("chats", "c1")], total: 1, state: "ok" } }),
    });
    renderOverlay();
    await userEvent.click(screen.getByText("chats c1"));
    expect(navigateSpy).toHaveBeenCalledWith("/chats/c1");
    expect(onClose).toHaveBeenCalled();
  });

});

describe("GlobalSearchModal, keyboard", () => {
  function twoSections() {
    return response({
      chats: { rows: [row("chats", "c1", { at: 300 }), row("chats", "c2", { at: 200 })], total: 9, state: "ok" },
      runs: { rows: [row("runs", "r1", { at: 100 })], total: 1, state: "ok" },
    });
  }

  async function openWith(over: HookOverrides = {}) {
    stubHook({ response: twoSections(), ...over });
    renderOverlay();
    return screen.getByRole("combobox");
  }

  it("puts the caret back on the first row once a sort change settles", async () => {
    const page = (ids: string[]) =>
      response({
        chats: { rows: ids.map((id) => row("chats", id, { at: Number(id.slice(1)) })), total: 3, state: "ok" },
      });
    stubHook({ facet: "chats", response: page(["c1", "c2"]) });
    const view = renderOverlay();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("combobox").getAttribute("aria-activedescendant")).toContain("row:chats:c2");
    stubHook({ facet: "chats", sort: "name", settled: false, response: page(["c1", "c2"]) });
    view.rerenderSame();
    stubHook({ facet: "chats", sort: "name", response: page(["c3", "c2", "c1"]) });
    view.rerenderSame();
    expect(screen.getByRole("combobox").getAttribute("aria-activedescendant")).toContain("row:chats:c3");
  });

  it("keeps the caret where it was when another page is appended", async () => {
    const page = (ids: string[]) =>
      response({ agents: { rows: ids.map((id) => row("agents", id)), total: 3, state: "ok", next: null } });
    stubHook({ facet: "agents", response: page(["a1", "a2"]) });
    const view = renderOverlay();
    const input = screen.getByRole("combobox");
    await userEvent.keyboard("{ArrowDown}");
    expect(input.getAttribute("aria-activedescendant")).toContain("row:agents:a2");
    stubHook({ facet: "agents", response: page(["a1", "a2", "a3"]) });
    view.rerenderSame();
    expect(screen.getByRole("combobox").getAttribute("aria-activedescendant")).toContain("row:agents:a2");
  });

  it("moves the caret with the arrows, End and Home, and follows it with aria-activedescendant", async () => {
    const input = await openWith();
    expect(input.getAttribute("aria-activedescendant")).toContain("row:chats:c1");
    await userEvent.keyboard("{ArrowDown}");
    expect(input.getAttribute("aria-activedescendant")).toContain("row:chats:c2");
    await userEvent.keyboard("{End}");
    expect(input.getAttribute("aria-activedescendant")).toContain("row:runs:r1");
    await userEvent.keyboard("{Home}");
    expect(input.getAttribute("aria-activedescendant")).toContain("row:chats:c1");
    await userEvent.keyboard("{ArrowUp}");
    expect(input.getAttribute("aria-activedescendant")).toContain("row:runs:r1");
  });

  it("opens the active row on Enter and closes", async () => {
    await openWith();
    await userEvent.keyboard("{Enter}");
    expect(navigateSpy).toHaveBeenCalledWith("/chats/c1");
    expect(onClose).toHaveBeenCalled();
  });

  it("opens a new tab on Meta+Enter and stays open", async () => {
    const openSpy = vi.fn();
    vi.stubGlobal("open", openSpy);
    await openWith();
    await userEvent.keyboard("{Meta>}{Enter}{/Meta}");
    expect(openSpy).toHaveBeenCalledWith("/chats/c1", "_blank", "noopener");
    expect(onClose).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("cycles the facet rail with Tab and Shift+Tab", async () => {
    const input = await openWith();
    await userEvent.keyboard("{Tab}");
    expect(setFacet).toHaveBeenCalledWith("chats");
    setFacet.mockClear();
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
    expect(setFacet).toHaveBeenCalledWith("documents");
    // The dialog's focus trap never gets the Tab, so the field keeps focus.
    expect(input).toHaveFocus();
  });

  it("closes on Escape exactly once", async () => {
    await openWith();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes only itself on Escape when it is open over another dialog", async () => {
    const underneath = vi.fn();
    stubHook({ response: response({}) });
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <Modal open onOpenChange={underneath}>
            <ModalContent>
              <ModalTitle>Settings</ModalTitle>
              <GlobalSearchModal open onClose={onClose} />
            </ModalContent>
          </Modal>
        ),
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    expect(await screen.findByRole("dialog", { name: "Search" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(underneath).not.toHaveBeenCalled();
  });

  it("returns focus to the input when a character is typed elsewhere", async () => {
    const input = await openWith();
    const close = screen.getByRole("button", { name: "Close search" });
    close.focus();
    expect(document.activeElement).toBe(close);
    await userEvent.keyboard("r");
    expect(document.activeElement).toBe(input);
  });
});

describe("GlobalSearchModal, scope chip", () => {
  const chip = () => screen.queryByRole("button", { name: "Remove the Chats filter" });

  it("removes itself on click and keeps focus in the field", async () => {
    const user = userEvent.setup();
    stubHook({ scope: "chats", facet: "chats" });
    renderOverlay({ initialFacet: "chats" });
    await user.click(chip()!);
    expect(clearScope).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("combobox")).toHaveFocus();
  });

  it.each([
    ["", 1],
    ["renewal", 0],
  ])("Backspace with query %j clears the scope %i times", async (query, calls) => {
    const user = userEvent.setup();
    stubHook({ scope: "chats", facet: "chats", query });
    renderOverlay({ initialFacet: "chats" });
    await user.keyboard("{Backspace}");
    expect(clearScope).toHaveBeenCalledTimes(calls);
  });
});

describe("GlobalSearchModal, sort control", () => {
  it("switches to the A–Z sort from the sort menu", async () => {
    stubHook();
    renderOverlay();
    await userEvent.click(screen.getByRole("button", { name: "Sort results" }));
    const menu = await screen.findByRole("menu");
    await userEvent.click(within(menu).getByText("A–Z"));
    expect(setSort).toHaveBeenCalledWith("name");
  });

  it("orders the mixed list A–Z under the name sort", () => {
    stubHook({
      sort: "name",
      response: response({
        chats: { rows: [row("chats", "c1", { title: "Zeta", at: 900 })], total: 1, state: "ok" },
        agents: { rows: [row("agents", "a1", { title: "alpha", at: 1 })], total: 1, state: "ok" },
      }),
    });
    renderOverlay();
    expect(screen.getAllByRole("option").map((option) => option.id.split("row:")[1])).toEqual([
      "agents:a1",
      "chats:c1",
    ]);
  });
});
