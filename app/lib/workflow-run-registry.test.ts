import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  getTrackedRunsSnapshot,
  onRunSuperseded,
  resetTrackedRuns,
  runTraceHref,
  subscribeTrackedRuns,
  supersedeRun,
  trackRun,
  type TrackedRun,
} from "./workflow-run-registry";

const entry = (overrides: Partial<TrackedRun> & { runId: string }): TrackedRun => ({
  workflowName: "Support Escalation",
  traceHrefTemplate: "/workflow/draft/d1?mode=run&run={runId}",
  nodeLabels: { n1: "Fetch customer" },
  canMutate: true,
  ...overrides,
});

beforeEach(() => {
  resetTrackedRuns();
});

describe("workflow run registry", () => {
  it("tracks runs in start order and updates a re-tracked run in place", () => {
    trackRun(entry({ runId: "a", workflowName: "Untitled" }));
    trackRun(entry({ runId: "b" }));
    trackRun(entry({ runId: "a", workflowName: "Support Escalation" }));
    const snapshot = getTrackedRunsSnapshot();
    expect(snapshot.map((run) => run.runId)).toEqual(["a", "b"]);
    expect(snapshot[0].workflowName).toBe("Support Escalation");
  });

  it("does not notify when re-tracking changes nothing", () => {
    trackRun(entry({ runId: "a" }));
    const listener = vi.fn();
    subscribeTrackedRuns(listener);
    trackRun(entry({ runId: "a" }));
    expect(listener).not.toHaveBeenCalled();
  });

  it("resolves the trace link from the template", () => {
    trackRun(entry({ runId: "a b" }));
    expect(runTraceHref(getTrackedRunsSnapshot()[0])).toBe("/workflow/draft/d1?mode=run&run=a%20b");
  });

  describe("supersede", () => {
    it("swaps the run id in place, keeps metadata, and tells listeners", () => {
      const listener = vi.fn();
      onRunSuperseded(listener);
      trackRun(entry({ runId: "old", workflowName: "Support Escalation" }));
      trackRun(entry({ runId: "other" }));
      supersedeRun("old", "new");
      const snapshot = getTrackedRunsSnapshot();
      expect(snapshot.map((run) => run.runId)).toEqual(["new", "other"]);
      expect(snapshot[0].workflowName).toBe("Support Escalation");
      expect(runTraceHref(snapshot[0])).toBe("/workflow/draft/d1?mode=run&run=new");
      expect(listener).toHaveBeenCalledWith("old", "new");
    });

    it("ignores an untracked or unchanged run", () => {
      const listener = vi.fn();
      onRunSuperseded(listener);
      supersedeRun("nope", "new");
      trackRun(entry({ runId: "a" }));
      supersedeRun("a", "a");
      expect(listener).not.toHaveBeenCalled();
    });

    it("does not leave a duplicate when the new id is already tracked", () => {
      trackRun(entry({ runId: "old" }));
      trackRun(entry({ runId: "new" }));
      supersedeRun("old", "new");
      expect(getTrackedRunsSnapshot().map((run) => run.runId)).toEqual(["new"]);
    });
  });
});
