import { fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";

import type { LogRoundSummary, LogSessionMeta } from "~/lib/audit-logs.types";
import { LogsRoundPanel } from "./logs-round-panel";

const SESSION: LogSessionMeta = {
  runId: "run-1",
  agent: "Support Triage",
  model: "gpt-4o",
  startedAt: "2026-07-01T10:00:00Z",
  summary: {
    totalRounds: 3,
    avgAlignmentScore: 70,
    stableRounds: 1,
    driftRounds: 1,
    refusalRounds: 0,
  },
};

const ROUNDS: LogRoundSummary[] = [
  { round: 0, userContent: "first prompt", state: "stable", alignmentScore: 91, latencyMs: 700 },
  { round: 1, userContent: "second prompt", state: "mildDrift", alignmentScore: 62, latencyMs: 800 },
  { round: 2, userContent: "third prompt", scoringPending: true, latencyMs: 900 },
];

type RoundLoader = (args: { params: { chatId?: string; roundIndex?: string } }) => unknown;

const EMPTY_ROUND: RoundLoader = ({ params }) => ({
  chatId: params.chatId,
  roundIndex: Number(params.roundIndex),
  round: null,
  scoringPending: false,
});

function setup(overrides: Partial<Parameters<typeof LogsRoundPanel>[0]> = {}, loader: RoundLoader = EMPTY_ROUND) {
  const onClose = vi.fn();
  const onNavigateToRound = vi.fn();
  const props = {
    open: true,
    onClose,
    chatId: "chat-1",
    roundIndex: 1,
    session: SESSION,
    roundSummaries: ROUNDS,
    onNavigateToRound,
    ...overrides,
  };
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <div className="relative">
            <LogsRoundPanel {...props} />
            <input aria-label="Search" />
          </div>
        ),
      },
      {
        path: "/api/audit-logs/:chatId/round/:roundIndex",
        loader,
      },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  return { onClose, onNavigateToRound };
}

describe("LogsRoundPanel", () => {
  it("titles the header with the round's position in the session", () => {
    setup();
    expect(screen.getByText("Round 2 of 3")).toBeInTheDocument();
  });

  it("labels an unscored round as pending instead of guessing a state", () => {
    setup({ roundIndex: 2 });
    expect(screen.getByText("Scoring pending")).toBeInTheDocument();
  });

  it("closes on Escape and on the header X", () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("steps rounds from the header arrows", () => {
    const { onNavigateToRound } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(onNavigateToRound).toHaveBeenLastCalledWith(0);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onNavigateToRound).toHaveBeenLastCalledWith(2);
  });

  it("disables, without hiding, the arrow that would run off the start of the session", () => {
    const { onNavigateToRound } = setup({ roundIndex: 0 });
    const prev = screen.getByRole("button", { name: "Previous" });
    expect(prev).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(prev);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onNavigateToRound).not.toHaveBeenCalled();
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).not.toHaveAttribute("aria-disabled");
    fireEvent.click(next);
    expect(onNavigateToRound).toHaveBeenLastCalledWith(1);
  });

  it("disables, without hiding, the arrow that would run off the end of the session", () => {
    const { onNavigateToRound } = setup({ roundIndex: 2 });
    const next = screen.getByRole("button", { name: "Next" });
    expect(next).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(next);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onNavigateToRound).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onNavigateToRound).toHaveBeenLastCalledWith(1);
  });

  it("steps rounds with the arrow keys", () => {
    const { onNavigateToRound } = setup();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onNavigateToRound).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(onNavigateToRound).toHaveBeenLastCalledWith(2);
  });

  it("leaves the arrow keys to a focused text field", () => {
    const { onNavigateToRound } = setup();
    const input = screen.getByLabelText("Search");
    fireEvent.keyDown(input, { key: "ArrowLeft" });
    expect(onNavigateToRound).not.toHaveBeenCalled();
  });

  it("does not listen for arrow keys while closed", () => {
    const { onNavigateToRound } = setup({ open: false });
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(onNavigateToRound).not.toHaveBeenCalled();
  });

  it("puts both exports in the footer, disabled until the round detail is in", () => {
    setup();
    expect(screen.getByRole("button", { name: /Export CSV/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Export Dialog/ })).toBeDisabled();
  });

  it("marks the transition and reply sections busy while the round loads", () => {
    setup({}, () => new Promise(() => {}));
    const transition = screen.getByRole("heading", { name: "State transition" }).closest("section");
    const reply = screen.getByRole("heading", { name: "Reply" }).closest("section");
    expect(transition).toHaveAttribute("aria-busy", "true");
    expect(reply).toHaveAttribute("aria-busy", "true");
  });

  it("announces a round that failed to load", async () => {
    setup({}, ({ params }) => ({
      chatId: params.chatId,
      roundIndex: Number(params.roundIndex),
      round: null,
      error: "Couldn't load this round.",
    }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load this round.");
    const transition = screen.getByRole("heading", { name: "State transition" }).closest("section");
    expect(transition).not.toHaveAttribute("aria-busy");
    expect(within(transition as HTMLElement).queryByText("No state transition for this round.")).toBeInTheDocument();
  });
});
