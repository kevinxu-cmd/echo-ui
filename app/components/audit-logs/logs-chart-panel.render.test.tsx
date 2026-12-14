import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import type { LogChatRow, LogRoundSummary } from "~/lib/audit-logs.types";
import { LogsChartPanel, LogsListChartPanel } from "./logs-chart-panel";

const CHAT: LogChatRow = {
  _id: "chat-1",
  title: "Document Summary Request",
  agentId: "agent-1",
  agent: "Knowledge Crawler",
  model: "gemini/gemini-3.1-flash-lite",
  totalRounds: 3,
  avgAlignmentScore: 83.3,
  startedAt: "2026-09-03T20:28:00.000Z",
};

const ROUNDS: LogRoundSummary[] = [
  { round: 0, state: "stable", alignmentScore: 80 },
  { round: 1, state: "mildDrift", alignmentScore: 66 },
  { round: 2, state: "stable", alignmentScore: 84 },
];

function panel(over: Partial<Parameters<typeof LogsListChartPanel>[0]> = {}) {
  return render(
    <LogsListChartPanel
      chat={CHAT}
      roundSummaries={ROUNDS}
      loading={false}
      error={null}
      now={Date.UTC(2026, 8, 1)}
      timeZone="UTC"
      {...over}
    />,
  );
}

describe("LogsListChartPanel states", () => {
  it.each<[string, Parameters<typeof panel>[0], string]>([
    ["loading", { loading: true, roundSummaries: [] }, "Loading rounds…"],
    ["error", { error: "Could not load rounds.", roundSummaries: [] }, "Could not load rounds."],
    ["no chat", { chat: null, roundSummaries: [] }, "No session to display."],
  ])("shows the %s state", (_, over, message) => {
    panel(over);
    expect(screen.getByText(message)).toBeInTheDocument();
  });
});

const session = {
  runId: "run-1",
  agent: "Support Triage",
  model: "gpt-4o-mini",
  startedAt: "2026-09-08T10:00:00Z",
  summary: {
    totalRounds: 4,
    avgAlignmentScore: 82,
    stableRounds: 3,
    driftRounds: 1,
    refusalRounds: 0,
  },
};

describe("Audit trail deep link into a chat thread", () => {
  it.each([
    ["c1", "/chat/c1"],
    ["a b", "/chat/a%20b"],
  ])("points View chat for %j at %s", (chatId, href) => {
    render(
      <MemoryRouter>
        <LogsChartPanel
          chatTitle="Ticket 8841 escalation"
          chatId={chatId}
          now={Date.UTC(2026, 8, 1)}
          timeZone="UTC"
          session={session}
          roundSummaries={[]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "View chat" })).toHaveAttribute("href", href);
  });
});
