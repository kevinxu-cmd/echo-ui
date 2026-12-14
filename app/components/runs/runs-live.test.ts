import { describe, expect, it } from "vitest";

import {
  mergeRunsLive,
  parseKnownWaitingIds,
  resolveRunsView,
  runsLiveHref,
  type RunsLiveData,
  type RunsView,
  type RunsWorkflowRow,
} from "~/components/runs/runs-live";
import { DEFAULT_RUNS_QUERY } from "~/components/runs/runs-url-state";
import type { OrgRunStats, RunSummary } from "~/lib/workflows.mappers";

const STATS = { total: 1 } as OrgRunStats;

function run(id: string): RunSummary {
  return { id, createdAt: 1 } as RunSummary;
}

function workflowRow(workflowId: string, partial: Partial<RunsWorkflowRow> = {}): RunsWorkflowRow {
  return {
    workflowId,
    workflowName: workflowId,
    workflowOpenable: true,
    total: 1,
    succeeded: 1,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    medianDurationMs: null,
    lastRunAt: 1,
    lastRunStatus: "succeeded",
    unavailable: false,
    ...partial,
  };
}

function liveData(partial: Partial<RunsLiveData> = {}): RunsLiveData {
  return {
    view: "v1",
    runs: null,
    total: null,
    stats: null,
    waitingRuns: null,
    waitingByRunId: {},
    workflowRows: null,
    degraded: false,
    ...partial,
  };
}

function loaded(partial: Partial<RunsView> = {}): RunsView {
  return {
    runs: [run("loader-run")],
    total: 1,
    stats: STATS,
    waitingRuns: [],
    waitingByRunId: {},
    workflowRows: [],
    degraded: false,
    ...partial,
  };
}

describe("runsLiveHref", () => {
  it("carries the rendered grain, the view and the ids whose details are already in hand", () => {
    const href = runsLiveHref({
      query: { ...DEFAULT_RUNS_QUERY, grain: "run", q: "sync" },
      view: "v1",
      knownWaitingIds: ["a", "b"],
      full: false,
    });
    const url = new URL(href, "http://localhost");

    expect(url.pathname).toBe("/api/runs/live");
    expect(url.searchParams.get("grain")).toBe("run");
    expect(url.searchParams.get("q")).toBe("sync");
    expect(url.searchParams.get("view")).toBe("v1");
    expect(url.searchParams.get("known")).toBe("a,b");
    expect(url.searchParams.get("full")).toBeNull();
  });

  it("sends no known ids on a full refresh, so every detail is fetched again", () => {
    const url = new URL(
      runsLiveHref({ query: DEFAULT_RUNS_QUERY, view: "v1", knownWaitingIds: ["a"], full: true }),
      "http://localhost",
    );

    expect(url.searchParams.get("full")).toBe("1");
    expect(url.searchParams.get("known")).toBeNull();
    expect(url.searchParams.get("grain")).toBe("workflow");
  });
});

describe("parseKnownWaitingIds", () => {
  it("reads the comma list and ignores blanks", () => {
    expect([...parseKnownWaitingIds(new URLSearchParams("known=a,,b"))]).toEqual(["a", "b"]);
  });

  it("knows nothing on a full refresh", () => {
    expect(parseKnownWaitingIds(new URLSearchParams("known=a&full=1")).size).toBe(0);
  });
});

describe("mergeRunsLive", () => {
  it("keeps the fields a fast tick did not refresh and accumulates waiting details", () => {
    const first = mergeRunsLive(
      null,
      liveData({ stats: STATS, waitingByRunId: { a: { stepId: "s", question: null, waitingSince: 1, reviewFormat: null } } }),
    );
    const second = mergeRunsLive(
      first,
      liveData({ waitingByRunId: { b: { stepId: "t", question: null, waitingSince: 2, reviewFormat: null } } }),
    );

    expect(second.stats).toBe(STATS);
    expect(Object.keys(second.waitingByRunId).sort()).toEqual(["a", "b"]);
  });

  it("keeps the last workflow rows through the fast ticks between full refreshes", () => {
    const rows = [workflowRow("wf-1")];
    const first = mergeRunsLive(null, liveData({ workflowRows: rows }));
    const second = mergeRunsLive(first, liveData({ stats: STATS }));

    expect(second.workflowRows).toBe(rows);
  });

  it("starts over when the view changed", () => {
    const first = mergeRunsLive(null, liveData({ stats: STATS }));
    const next = mergeRunsLive(first, liveData({ view: "v2" }));

    expect(next.stats).toBeNull();
  });
});

describe("resolveRunsView", () => {
  it("is the loader's view until a poll lands", () => {
    const view = loaded();
    expect(resolveRunsView(view, null)).toBe(view);
  });

  it("lets the live payload override the loader and keeps only current waiting runs' details", () => {
    const resolved = resolveRunsView(
      loaded({
        waitingRuns: [run("old")],
        waitingByRunId: { old: { stepId: "s0", question: null, waitingSince: 0, reviewFormat: null } },
      }),
      liveData({
        runs: [run("fresh")],
        total: 9,
        waitingRuns: [run("new")],
        waitingByRunId: { new: { stepId: "s1", question: "Ship?", waitingSince: 5, reviewFormat: null } },
      }),
    );

    expect(resolved.runs.map((r) => r.id)).toEqual(["fresh"]);
    expect(resolved.total).toBe(9);
    expect(resolved.stats).toBe(STATS);
    expect(Object.keys(resolved.waitingByRunId)).toEqual(["new"]);
  });

  it("takes the polled workflow rows over the loader's", () => {
    const polled = [workflowRow("wf-1", { lastRunStatus: "running" })];
    const view = loaded({ workflowRows: [workflowRow("wf-1", { lastRunStatus: "failed" })] });

    expect(resolveRunsView(view, liveData({ workflowRows: polled })).workflowRows).toBe(polled);
    expect(resolveRunsView(view, liveData()).workflowRows).toBe(view.workflowRows);
  });

  it("stays degraded while a shown workflow row could not be loaded", () => {
    const view = loaded({ workflowRows: [workflowRow("wf-1", { unavailable: true })] });

    expect(resolveRunsView(view, liveData()).degraded).toBe(true);
    expect(resolveRunsView(view, liveData({ workflowRows: [workflowRow("wf-1")] })).degraded).toBe(false);
  });

  it("clears the degraded banner once a poll succeeds after a failed page load", () => {
    const failedLoad = { ...loaded(), degraded: true };
    expect(resolveRunsView(failedLoad, liveData({ degraded: false })).degraded).toBe(false);
    expect(resolveRunsView(failedLoad, null).degraded).toBe(true);
  });

  it("reports degraded when the latest poll could not refresh the table", () => {
    expect(resolveRunsView(loaded(), liveData({ degraded: true })).degraded).toBe(true);
  });
});
