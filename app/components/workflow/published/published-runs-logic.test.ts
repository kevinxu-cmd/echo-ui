import { describe, expect, it } from "vitest";

import { parseApprovalDecision } from "~/lib/workflow-view";
import type {
  RunDetail,
  RunStepAction,
  RunStepDetail,
  RunSummary,
} from "~/lib/workflows.mappers";
import { tableCsv } from "~/utils/csv";
import {
  canSeeRunPayloads,
  DEFAULT_RUNS_FILTER,
  deriveRunsTiles,
  filterRuns,
  meanRunCost,
  redactRunDetail,
  redactRunSummaries,
  resolveRunDetailAccess,
  runsExportTable,
} from "./published-runs-logic";

const EN = { t: (_key: string, fallback: string) => fallback, timeZone: "Asia/Taipei" };

function buildRunsCsv(runs: RunSummary[]): string {
  return tableCsv(runsExportTable(runs, EN));
}

function run(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "r1",
    workflowId: "w1",
    runNumber: 1,
    versionNumber: 4,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "api",
    input: { company: "Acme" },
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: 60_000,
    totalTokens: 1000,
    totalCost: 0.25,
    createdBy: "u1",
    createdByName: "Ada",
    createdAt: 1_000_000,
    startedAt: 1_000_000,
    completedAt: 1_060_000,
    ...overrides,
  };
}

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "s1",
    nodeId: "n1",
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: "input payload",
    outputData: "output payload",
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: 1,
    completedAt: 2,
    durationMs: 1,
    ...overrides,
  };
}

function detail(overrides: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "r1",
    workflowId: "w1",
    runNumber: 1,
    workflowName: "Brief",
    versionId: "v-4",
    versionNumber: 4,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "api",
    input: { company: "Acme" },
    output: "the brief",
    error: null,
    runError: null,
    durationMs: 60_000,
    totalTokens: 1000,
    totalCost: 0.25,
    createdBy: "u1",
    createdByName: "Ada",
    createdAt: 1_000_000,
    startedAt: 1_000_000,
    completedAt: 1_060_000,
    steps: [step()],
    events: [],
    actions: [],
    ...overrides,
  };
}

describe("canSeeRunPayloads", () => {
  it("grants the creator and editors, denies everyone else", () => {
    expect(canSeeRunPayloads({ createdBy: "u1" }, "u1", false)).toBe(true);
    expect(canSeeRunPayloads({ createdBy: "u1" }, "u2", true)).toBe(true);
    expect(canSeeRunPayloads({ createdBy: "u1" }, "u2", false)).toBe(false);
    expect(canSeeRunPayloads({ createdBy: "u1" }, null, false)).toBe(false);
    expect(canSeeRunPayloads({ createdBy: "u1" }, "", false)).toBe(false);
  });
});

describe("redactRunSummaries", () => {
  it("strips input only from runs the viewer is not entitled to", () => {
    const rows = redactRunSummaries(
      [run({ id: "mine", createdBy: "me" }), run({ id: "theirs", createdBy: "them" })],
      "me",
      false,
    );
    expect(rows[0].input).toEqual({ company: "Acme" });
    expect(rows[1].input).toBeNull();
    // Metadata survives redaction untouched.
    expect(rows[1].status).toBe("succeeded");
    expect(rows[1].totalCost).toBe(0.25);
  });
});

describe("resolveRunDetailAccess", () => {
  const own = { workflowId: "w1", createdBy: "me" };
  const theirs = { workflowId: "w1", createdBy: "them" };

  it("grants creators and editors, redacts for everyone else", () => {
    expect(resolveRunDetailAccess(own, "w1", "me", false)).toBe("full");
    expect(resolveRunDetailAccess(theirs, "w1", "me", true)).toBe("full");
    expect(resolveRunDetailAccess(theirs, "w1", "me", false)).toBe("redacted");
    expect(resolveRunDetailAccess(theirs, "w1", null, false)).toBe("redacted");
  });

  it("refuses a run from another workflow even for an editor of this one", () => {
    // ?run= is URL-controlled: this workflow's canWrite must never unlock a
    // foreign workflow's payloads.
    const foreign = { workflowId: "w2", createdBy: "them" };
    expect(resolveRunDetailAccess(foreign, "w1", "me", true)).toBe("not-found");
    expect(resolveRunDetailAccess(foreign, "w1", "me", false)).toBe("not-found");
    // A run you created elsewhere still does not belong on this page.
    expect(resolveRunDetailAccess({ workflowId: "w2", createdBy: "me" }, "w1", "me", false)).toBe(
      "not-found",
    );
  });

  it("refuses when the route carries no workflow id", () => {
    expect(resolveRunDetailAccess(own, null, "me", true)).toBe("not-found");
    expect(resolveRunDetailAccess(own, "", "me", true)).toBe("not-found");
  });
});

describe("redactRunDetail", () => {
  it("strips run and step payloads, keeping the trace shape", () => {
    const redacted = redactRunDetail(
      detail({
        steps: [
          step({ id: "s1", outputData: '{"decision":"approved","upstream_input":"secret"}' }),
          step({ id: "s2", inputData: null, outputData: null }),
        ],
      }),
    );
    expect(redacted.input).toBeNull();
    expect(redacted.output).toBeNull();
    expect(redacted.steps.map((s) => s.inputData)).toEqual([null, null]);
    expect(redacted.steps.map((s) => s.outputData)).toEqual([null, null]);
    expect(redacted.steps.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(redacted.steps[0].durationMs).toBe(1);
    expect(redacted.error).toBeNull();
  });

  it("keeps a payload-free decision envelope on decided checkpoint steps", () => {
    const redacted = redactRunDetail(
      detail({
        steps: [
          step({
            id: "s1",
            nodeType: "checkpoint",
            inputData: "## Confidential report",
            outputData:
              '{"decision":"rejected","comment":"needs sources","decided_by":"u1","upstream_input":"## Confidential report"}',
          }),
          step({ id: "s2", nodeType: "checkpoint", status: "waiting", inputData: "## Confidential report", outputData: null }),
        ],
      }),
    );
    expect(redacted.steps[0].inputData).toBeNull();
    expect(redacted.steps[0].outputData).not.toContain("Confidential");
    expect(parseApprovalDecision(redacted.steps[0].outputData)).toEqual({
      decision: "rejected",
      comment: "needs sources",
      decidedBy: "u1",
    });
    expect(redacted.steps[1].inputData).toBeNull();
    expect(redacted.steps[1].outputData).toBeNull();
  });

  describe("agent action records (design doc 8c: the fact is metadata, the content is payload)", () => {
    const actions: RunStepAction[] = [
      {
        id: "act-1",
        stepId: "s1",
        nodeId: "agent_1",
        sequence: 0,
        toolName: "send_email",
        callId: "call_abc",
        status: "succeeded",
        arguments: '{"to":"customer@example.com","body":"secret"}',
        output: "message queued for customer@example.com",
        error: null,
        argumentsTruncated: true,
        outputTruncated: false,
        createdAt: 1_050_000,
      },
      {
        id: "act-2",
        stepId: null,
        nodeId: "agent_1",
        sequence: 1,
        toolName: "web_search",
        callId: null,
        status: "no_output",
        arguments: "confidential query",
        output: null,
        error: "tool timed out",
        argumentsTruncated: false,
        outputTruncated: false,
        createdAt: 1_060_000,
      },
    ];

    it("strips the raw exception text out of a step_attempt_failed event", () => {
      // Events are governance records, but this one meta key is payload: the
      // engine copies up to 500 chars of the provider's error, which routinely
      // quotes the request that failed.
      const withEvents = detail({
        events: [
          {
            id: "ev-1",
            kind: "step_attempt_failed",
            actorId: null,
            actorName: null,
            nodeId: "agent_1",
            meta: { attempt: 2, loop_index: null, error: "400: refused prompt 'customer ssn ...'" },
            createdAt: 1_030_000,
          },
          {
            id: "ev-2",
            kind: "checkpoint_decision",
            actorId: "u1",
            actorName: "Ada",
            nodeId: "checkpoint_1",
            meta: { decision: "approved", comment: "looks fine" },
            createdAt: 1_040_000,
          },
        ],
      });

      const redacted = redactRunDetail(withEvents);

      expect(redacted.events[0].meta).toEqual({ attempt: 2, loop_index: null });
      // Governance meta is untouched: a decision and its human comment are
      // exactly what redaction exists to preserve.
      expect(redacted.events[1].meta).toEqual({ decision: "approved", comment: "looks fine" });
    });

    it("keeps every action row and all of its metadata", () => {
      const redacted = redactRunDetail(detail({ actions }));
      // An auditor must still be able to see WHICH tools ran, and how often.
      expect(redacted.actions.map((a) => a.id)).toEqual(["act-1", "act-2"]);
      expect(redacted.actions.map((a) => a.toolName)).toEqual(["send_email", "web_search"]);
      expect(redacted.actions[0]).toMatchObject({
        stepId: "s1",
        nodeId: "agent_1",
        sequence: 0,
        callId: "call_abc",
        status: "succeeded",
        argumentsTruncated: true,
        outputTruncated: false,
        createdAt: 1_050_000,
      });
      // An orphaned row (its execution was discarded by a rerun) survives too.
      expect(redacted.actions[1]).toMatchObject({ stepId: null, status: "no_output" });
      expect(redacted.actions[1].error).toBe("tool timed out");
    });

    it("nulls the arguments and output of every action", () => {
      const redacted = redactRunDetail(detail({ actions }));
      expect(redacted.actions.map((a) => a.arguments)).toEqual([null, null]);
      expect(redacted.actions.map((a) => a.output)).toEqual([null, null]);
      expect(JSON.stringify(redacted.actions)).not.toContain("secret");
      expect(JSON.stringify(redacted.actions)).not.toContain("confidential");
    });

  });
});

describe("filterRuns", () => {
  const runs = [
    run({ id: "a1", status: "succeeded", triggerType: "webhook", createdAt: 100_000 }),
    run({ id: "b2", status: "failed", triggerType: "cron", createdAt: 90_000 }),
    run({ id: "c3", status: "waiting", triggerType: "api", createdAt: 10_000, createdByName: "Grace" }),
  ];

  it("passes everything through on the default filter", () => {
    expect(filterRuns(runs, DEFAULT_RUNS_FILTER, 100_000)).toHaveLength(3);
  });

  it("filters by status and trigger", () => {
    expect(filterRuns(runs, { ...DEFAULT_RUNS_FILTER, status: "failed" }, 0).map((r) => r.id)).toEqual(["b2"]);
    expect(filterRuns(runs, { ...DEFAULT_RUNS_FILTER, trigger: "webhook" }, 0).map((r) => r.id)).toEqual(["a1"]);
  });

  it("bounds by date range against the given clock", () => {
    const nowMs = 100_000 + 24 * 60 * 60 * 1000;
    const inDay = filterRuns(runs, { ...DEFAULT_RUNS_FILTER, range: "24h" }, nowMs);
    expect(inDay.map((r) => r.id)).toEqual(["a1"]);
  });

  it("matches free text against id, creator, status, and trigger", () => {
    expect(filterRuns(runs, { ...DEFAULT_RUNS_FILTER, query: "grace" }, 0).map((r) => r.id)).toEqual(["c3"]);
    expect(filterRuns(runs, { ...DEFAULT_RUNS_FILTER, query: "v1" }, 0)).toEqual([]);
    expect(filterRuns(runs, { ...DEFAULT_RUNS_FILTER, query: "webhook" }, 0).map((r) => r.id)).toEqual(["a1"]);
    expect(filterRuns(runs, { ...DEFAULT_RUNS_FILTER, query: "b2" }, 0).map((r) => r.id)).toEqual(["b2"]);
  });

  it("matches the run number and the joined workflow name", () => {
    const rows = [run({ id: "r1", runNumber: 4810 }), run({ id: "r2", runNumber: 12 })];
    expect(filterRuns(rows, { ...DEFAULT_RUNS_FILTER, query: "4810" }, Date.now()).map((r) => r.id)).toEqual(["r1"]);
    const joined = [{ ...run({ id: "r3" }), workflowName: "Renewal risk sweep" }];
    expect(filterRuns(joined, { ...DEFAULT_RUNS_FILTER, query: "renewal" }, Date.now()).map((r) => r.id)).toEqual(["r3"]);
  });

});

describe("deriveRunsTiles", () => {
  it("computes window figures over terminal runs and counts waiting runs", () => {
    const tiles = deriveRunsTiles([
      run({ durationMs: 10_000 }),
      run({ durationMs: 30_000 }),
      run({ status: "failed", durationMs: 50_000 }),
      run({ status: "waiting" }),
      run({ status: "running" }),
    ]);
    expect(tiles.sampleSize).toBe(3);
    expect(tiles.successRate).toBeCloseTo(2 / 3);
    expect(tiles.medianDurationMs).toBe(30_000);
    expect(tiles.p95DurationMs).toBe(50_000);
    expect(tiles.needsAttention).toBe(1);
  });

  it("returns nulls for an empty window", () => {
    const tiles = deriveRunsTiles([]);
    expect(tiles.successRate).toBeNull();
    expect(tiles.medianDurationMs).toBeNull();
    expect(tiles.needsAttention).toBe(0);
  });
});

describe("meanRunCost", () => {
  it("averages terminal runs with a known cost", () => {
    expect(
      meanRunCost([
        run({ totalCost: 0.1 }),
        run({ totalCost: 0.3 }),
        run({ status: "running", totalCost: 99 }),
        run({ totalCost: null }),
      ]),
    ).toBeCloseTo(0.2);
  });

  describe("buildRunsCsv", () => {
    it("carries table metadata only - never input or payloads - newest first", () => {
      const base = {
        workflowId: "w1", versionNumber: 1, sourceDraftId: "d1", sourceDraftVersionId: "dv4",
        status: "succeeded" as const, triggerType: "api" as const,
        input: { secret: "payload" }, nodeCount: 3, succeededCount: 3, failedCount: 0, durationMs: 1000,
        totalTokens: null, totalCost: null, createdBy: "u1", createdByName: "Ada", startedAt: null, completedAt: null,
      };
      const csv = buildRunsCsv([
        { ...base, id: "r1", runNumber: 1, createdAt: Date.UTC(2026, 0, 1) },
        { ...base, id: "r2", runNumber: 2, createdAt: Date.UTC(2026, 0, 2), createdByName: null },
      ]);
      const lines = csv.split("\n");
      expect(lines[0]).toBe(
        "Run,Run ID,Status,Trigger,Started,Duration (ms),Steps,Succeeded steps,Failed steps,Started by",
      );
      expect(lines[1]).toBe("2,r2,succeeded,api,2026-01-02 08:00,1000,3,3,0,u1");
      expect(lines[2]).toBe("1,r1,succeeded,api,2026-01-01 08:00,1000,3,3,0,Ada");
      expect(csv).not.toContain("payload");
    });

    it("neutralises a starter name a spreadsheet would run as a formula", () => {
      const csv = buildRunsCsv([run({ createdByName: "=HYPERLINK(1)" })]);
      expect(csv.split("\n")[1].endsWith(",'=HYPERLINK(1)")).toBe(true);
    });
  });
});
