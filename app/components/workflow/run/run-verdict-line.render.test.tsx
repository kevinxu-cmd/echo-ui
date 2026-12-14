import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { RunDetail } from "~/lib/workflows.mappers";
import { RunVerdictLine } from "./run-verdict-line";

function detail(overrides: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "3f2a09c1-aaaa-bbbb-cccc-dddddddddddd",
    workflowId: "wf-1",
    runNumber: 1,
    workflowName: "Untitled Workflow",
    // A draft run's version snapshot lives on the hidden carrier workflow, so
    // versionNumber here is a run counter, not the version the author knows.
    versionId: "carrier-ver-10",
    versionNumber: 10,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "cancelled",
    triggerType: "manual",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: null,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: "Org Admin",
    createdAt: 0,
    startedAt: null,
    completedAt: null,
    steps: [],
    events: [],
    actions: [],
    ...overrides,
  };
}

describe("RunVerdictLine identity", () => {
  it("names the run by its number, never by a version number of its own", () => {
    render(
      <RunVerdictLine
        status="cancelled"
        runError={null}
        steps={[]}
        detail={detail({ runNumber: 12 })}
        nowMs={60_000}
      />,
    );
    expect(screen.getByText("Run 12")).toBeInTheDocument();
    expect(screen.getByText("1m ago")).toBeInTheDocument();
    // The host owns the version identity; deriving a second, different number
    // from the carrier snapshot here is what made the page contradict itself.
    expect(screen.queryByText(/v10/)).not.toBeInTheDocument();
  });

  it("falls back to a plain Run when the run has no number", () => {
    render(
      <RunVerdictLine
        status="cancelled"
        runError={null}
        steps={[]}
        detail={detail({ runNumber: 0 })}
        nowMs={60_000}
      />,
    );
    expect(screen.getByText("Run")).toBeInTheDocument();
    expect(screen.queryByText(/Run 0/)).not.toBeInTheDocument();
  });
});
