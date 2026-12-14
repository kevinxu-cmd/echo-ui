import { render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ColumnDef } from "~/components/ui/organisms/data-table";
import type { LogRoundSummary } from "~/lib/audit-logs.types";
import { useRoundColumns } from "./logs-rounds-columns";

const ROUND: LogRoundSummary = {
  round: 4,
  userContent: "Why was my refund declined?",
  state: "mildDrift",
  alignmentScore: 62.35,
  latencyMs: 1234,
  createdAt: "2026-07-01T10:00:00Z",
};

function columns(): ColumnDef<LogRoundSummary>[] {
  return renderHook(() => useRoundColumns()).result.current;
}

function cell(key: string, round: LogRoundSummary) {
  const col = columns().find((c) => c.key === key)!;
  render(<>{col.cell(round)}</>);
}

describe("useRoundColumns", () => {

  it("declares no comparators - order comes from sortRounds, which keeps pending last in both directions", () => {
    expect(columns().every((c) => c.compare === undefined)).toBe(true);
  });

  it("numbers rounds from one", () => {
    cell("round", ROUND);
    expect(screen.getByText("#5")).toBeInTheDocument();
  });

  it("shows a pending pill instead of a state when scoring has not finished", () => {
    cell("state", { ...ROUND, scoringPending: true });
    expect(screen.getByText("Scoring pending")).toBeInTheDocument();
  });

  it("dashes the alignment score while the round is unscored", () => {
    cell("alignmentScore", { ...ROUND, scoringPending: true });
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("dashes a missing latency", () => {
    cell("latencyMs", { ...ROUND, latencyMs: undefined });
    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("dashes an unparseable timestamp rather than inventing one", () => {
    cell("createdAt", { ...ROUND, createdAt: "not-a-date" });
    expect(screen.getByText("-")).toBeInTheDocument();
  });
});
