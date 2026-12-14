import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";

import type { LogRoundSummary } from "~/lib/audit-logs.types";
import { LogsRoundsTable } from "./logs-rounds-table";

const ROUNDS: LogRoundSummary[] = [
  {
    round: 0,
    userContent: "first prompt",
    state: "stable",
    alignmentScore: 91,
    latencyMs: 700,
    createdAt: "2026-07-01T10:00:00Z",
  },
  {
    round: 1,
    userContent: "second prompt",
    scoringPending: true,
    latencyMs: 800,
    createdAt: "2026-07-01T10:01:00Z",
  },
  {
    round: 2,
    userContent: "third prompt",
    state: "severeDrift",
    alignmentScore: 31,
    latencyMs: 900,
    createdAt: "2026-07-01T10:02:00Z",
  },
];

function setup(overrides: Partial<Parameters<typeof LogsRoundsTable>[0]> = {}) {
  const onSelectRound = vi.fn();
  const onHighlightRound = vi.fn();
  const onLoadMore = vi.fn();
  render(
    <MemoryRouter>
      <LogsRoundsTable
        rounds={ROUNDS}
        totalRounds={12}
        selectedRound={null}
        onSelectRound={onSelectRound}
        highlightedRound={null}
        onHighlightRound={onHighlightRound}
        hasMore
        loadingMore={false}
        loadError={null}
        onLoadMore={onLoadMore}
        {...overrides}
      />
    </MemoryRouter>,
  );
  return { onSelectRound, onHighlightRound, onLoadMore };
}

function rowOrder(): number[] {
  return screen
    .getAllByRole("button", { name: /^View round \d+ details$/ })
    .map((b) => Number(/^View round (\d+) details$/.exec(b.getAttribute("aria-label")!)![1]));
}

function sortBy(label: string) {
  fireEvent.click(screen.getByRole("button", { name: `Sort by ${label}` }));
}

describe("LogsRoundsTable", () => {
  it("renders one activatable row per loaded round, chronological by default", () => {
    setup();
    expect(rowOrder()).toEqual([1, 2, 3]);
  });

  it("opens the round panel with the round number, not the row index", () => {
    const { onSelectRound } = setup();
    fireEvent.click(screen.getByRole("button", { name: "View round 3 details" }));
    expect(onSelectRound).toHaveBeenCalledWith(2);
  });

  it("reports row hover so the chart can highlight the same round", () => {
    const { onHighlightRound } = setup();
    const row = document.getElementById("2")!;
    fireEvent.mouseEnter(row);
    expect(onHighlightRound).toHaveBeenCalledWith(2);
    fireEvent.mouseLeave(row);
    expect(onHighlightRound).toHaveBeenLastCalledWith(null);
  });

  it("keeps unscored rounds last under both sort directions", () => {
    setup();
    sortBy("Alignment score");
    expect(rowOrder()).toEqual([1, 3, 2]);
    sortBy("Alignment score");
    expect(rowOrder()).toEqual([3, 1, 2]);
  });

  it("sorts State by drift severity, not alphabetically", () => {
    setup();
    sortBy("State");
    expect(rowOrder()).toEqual([1, 3, 2]);
  });

  it("keeps load-more in the footer under every sort (it no longer flips to the top)", () => {
    const { onLoadMore } = setup();
    const loadMore = () => screen.getByRole("button", { name: /Load more rounds/ });
    const firstRow = () => screen.getAllByRole("button", { name: /^View round \d+ details$/ })[0];
    expect(firstRow().compareDocumentPosition(loadMore()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    sortBy("#");
    expect(rowOrder()).toEqual([3, 2, 1]);
    expect(firstRow().compareDocumentPosition(loadMore()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(loadMore());
    expect(onLoadMore).toHaveBeenCalled();
  });

  it("hides load-more once every page is in", () => {
    setup({ hasMore: false });
    expect(screen.queryByRole("button", { name: /Load more rounds/ })).toBeNull();
  });

  it("surfaces a page load error next to the control", () => {
    setup({ loadError: "Could not load more rounds." });
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load more rounds.");
  });

  it("selects rounds by default (D11) and exports the selection as CSV in the session export's columns", () => {
    const download = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      download(this.download);
    });
    try {
      setup({ exportName: "run-42" });
      fireEvent.click(screen.getByRole("checkbox", { name: /select view round 1 details/i }));
      fireEvent.click(screen.getByRole("checkbox", { name: /select view round 3 details/i }));
      expect(screen.getByRole("toolbar", { name: /bulk actions/i })).toHaveTextContent("2 selected");
      fireEvent.click(screen.getByRole("button", { name: /export csv/i }));
      expect(download).toHaveBeenCalledWith("run-42-rounds.csv");
    } finally {
      click.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("shows an empty state rather than a bare table when the session has no rounds", () => {
    setup({ rounds: [], hasMore: false });
    expect(screen.getByText("No rounds in this run.")).toBeInTheDocument();
  });
});
