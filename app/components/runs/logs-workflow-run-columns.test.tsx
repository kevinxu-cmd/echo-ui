import { render, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { ColumnDef } from "~/components/ui/organisms/data-table";
import type { RunSummary } from "~/lib/workflows.mappers";
import { parseRunsQuery, type RunsQueryState } from "~/components/runs/runs-url-state";
import {
  logsRunsTableSort,
  runSortKeyForColumn,
  useLogsRunColumns,
} from "./logs-workflow-run-columns";

const T0 = 1_756_304_282_000;

function run(over: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "run-1",
    workflowId: "wf-1",
    workflowName: "Support escalation",
    runNumber: 12,
    versionNumber: 1,
    sourceDraftId: "draft-1",
    sourceDraftVersionId: "draft-version-3",
    status: "succeeded",
    triggerType: "manual",
    input: null,
    nodeCount: 5,
    succeededCount: 5,
    failedCount: 0,
    durationMs: 1_500,
    totalTokens: 1200,
    totalCost: 0.004,
    createdBy: "u1",
    createdByName: "Jordan",
    createdAt: T0,
    startedAt: T0,
    completedAt: T0 + 1_500,
    ...over,
  };
}

function columns(): ColumnDef<RunSummary>[] {
  return renderHook(() => useLogsRunColumns()).result.current;
}

describe("useLogsRunColumns", () => {

  it("leaves every column's order to the loader, so no column carries a comparator", () => {
    expect(columns().filter((c) => c.compare != null)).toEqual([]);
  });

  it("offers a sort button only for the four columns the loader can sort by", () => {
    const sortable = columns().filter((c) => c.sortable !== false).map((c) => c.key);
    expect(sortable).toEqual(["workflow", "status", "started", "duration"]);
  });

  it("reads steps as finished over total", () => {
    const { container } = render(<>{columns().find((c) => c.key === "steps")!.cell(run({ succeededCount: 3, failedCount: 1 }))}</>);
    expect(container.textContent).toBe("3/5");
  });

  it("blanks steps for a run with no steps rather than showing 0/0", () => {
    const { container } = render(<>{columns().find((c) => c.key === "steps")!.cell(run({ nodeCount: 0, succeededCount: 0 }))}</>);
    expect(container.textContent).toBe("-");
  });

  it("blanks tokens, cost and duration a run has not reported", () => {
    for (const key of ["tokens", "cost", "duration"]) {
      const { container } = render(
        <>{columns().find((c) => c.key === key)!.cell(run({ totalTokens: null, totalCost: null, durationMs: null }))}</>,
      );
      expect(container.textContent).toBe("-");
    }
  });

  it("opens each sortable column in the direction the loader defaults to", () => {
    const byKey = new Map(columns().map((c) => [c.key, c.firstDir]));
    expect(byKey.get("workflow")).toBe("asc");
    expect(byKey.get("status")).toBe("desc");
    expect(byKey.get("started")).toBe("desc");
    expect(byKey.get("duration")).toBe("desc");
  });
});

describe("runSortKeyForColumn", () => {
  it("maps a sortable column onto its loader sort field", () => {
    expect(runSortKeyForColumn("workflow")).toBe("workflow");
    expect(runSortKeyForColumn("status")).toBe("status");
    expect(runSortKeyForColumn("started")).toBe("created_at");
    expect(runSortKeyForColumn("duration")).toBe("duration");
  });

  it("returns null for a column the loader cannot sort by", () => {
    expect(runSortKeyForColumn("tokens")).toBeNull();
    expect(runSortKeyForColumn("cost")).toBeNull();
  });
});

describe("logsRunsTableSort", () => {
  it("renders the loader's query as the header state", () => {
    expect(logsRunsTableSort({ sort: "created_at", order: "desc" })).toEqual({ key: "started", dir: "desc" });
    expect(logsRunsTableSort({ sort: "workflow", order: "asc" })).toEqual({ key: "workflow", dir: "asc" });
  });

  it("round-trips every sort field a URL can carry", () => {
    for (const field of ["created_at", "duration", "status", "workflow"] as const) {
      const query: RunsQueryState = parseRunsQuery(
        new URLSearchParams({ sort: field, order: "asc" }),
      );
      expect(runSortKeyForColumn(logsRunsTableSort(query).key)).toBe(field);
    }
  });
});
