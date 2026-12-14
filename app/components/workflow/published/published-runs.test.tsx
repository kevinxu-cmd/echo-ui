import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { RunSummary } from "~/lib/workflows.mappers";
import { PublishedRuns } from "./published-runs";

function run(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "run-aaaa1111",
    workflowId: "w1",
    runNumber: 1,
    versionNumber: 4,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "api",
    input: null,
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: 69_000,
    totalTokens: 31_000,
    totalCost: 0.28,
    createdBy: "u1",
    createdByName: "Ada",
    createdAt: Date.now(),
    startedAt: Date.now(),
    completedAt: Date.now(),
    ...overrides,
  };
}

function renderRuns(runs: RunSummary[]) {
  return render(
    <PublishedRuns
      runs={runs}
      lifetimeTotal={runs.length}
      workflowCreatedAt={1_000_000}
      currentUserId="u1"
      onOpenRun={vi.fn()}
      onCancelRun={vi.fn()}
      cancellingRunId={null}
      onRetryRun={vi.fn()}
      retrying={false}
      onRunNow={vi.fn()}
      runDisabled={false}
      running={false}
    />,
  );
}

describe("PublishedRuns empty states", () => {
  it("offers Run now and no filters when nothing has ever run", () => {
    renderRuns([]);

    expect(screen.getByText(/No runs yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run now" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Search runs")).not.toBeInTheDocument();
  });

  it("ghosts only the figures that have no data when runs are still in flight", () => {
    renderRuns([run({ status: "running", durationMs: null, totalCost: null })]);

    expect(screen.getByLabelText("Search runs")).toBeInTheDocument();
    expect(screen.getByText("no finished runs yet")).toBeInTheDocument();
    expect(screen.getByText("no timings recorded")).toBeInTheDocument();
    expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
  });
});
