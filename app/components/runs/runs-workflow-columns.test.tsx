import { render, renderHook, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { RunsWorkflowRow } from "~/components/runs/runs-live";

import { useRunsWorkflowColumns } from "./runs-workflow-columns";

function row(partial: Partial<RunsWorkflowRow> = {}): RunsWorkflowRow {
  return {
    workflowId: "wf-1",
    workflowName: "Alpha sync",
    workflowOpenable: true,
    total: 12,
    succeeded: 9,
    failed: 3,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    medianDurationMs: 1500,
    lastRunAt: 1_770_000_000_000,
    lastRunStatus: "failed",
    unavailable: false,
    ...partial,
  };
}

function cells(target: RunsWorkflowRow) {
  const { result } = renderHook(() => useRunsWorkflowColumns());
  return Object.fromEntries(result.current.map((column) => [column.key, column.cell(target)]));
}

describe("useRunsWorkflowColumns", () => {

  it("gives a sometimes-failing workflow its failure rate as subtitle", () => {
    const c = cells(row());
    render(<>{c.workflow}</>);

    expect(screen.getByText("25% of finished runs ended badly")).toBeInTheDocument();
  });

  it("renders em dashes for a workflow whose numbers could not be loaded", () => {
    const c = cells(
      row({
        unavailable: true,
        total: 0,
        succeeded: 0,
        failed: 0,
        lastRunAt: null,
        lastRunStatus: null,
        medianDurationMs: null,
      }),
    );
    const { container } = render(
      <>
        {c.runs}
        {c.outcomes}
        {c.median}
        {c.lastRun}
      </>,
    );

    expect(container.textContent).not.toMatch(/\d/);
  });
});
