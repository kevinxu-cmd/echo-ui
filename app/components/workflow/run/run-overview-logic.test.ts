import { describe, expect, it } from "vitest";

import { RUN_QUEUE_STALL_MS } from "~/components/workflow/run/run-verdict-logic";
import {
  attemptChipLabel,
  deriveNodeCounts,
  deriveTimingRows,
  deriveTotalsRows,
  executionRowLabel,
  formatAbsoluteTimestamp,
  formatNodeCounts,
  formatRunInput,
  groupNodeActions,
  isExecutionExpanded,
  principalLine,
  statusSubline,
} from "~/components/workflow/run/run-overview-logic";
import type { RunStepAction } from "~/lib/workflows.mappers";

describe("statusSubline", () => {
  it("names the run by its number when it has one", () => {
    expect(statusSubline(false, "running", 12)).toBe("Run 12");
    expect(statusSubline(true, "running", 12)).toBe("Run 12 · live");
    expect(statusSubline(false, "succeeded", 12)).toBe("Run 12 · complete");
  });

  it("falls back to a plain Run rather than claiming Run 0", () => {
    expect(statusSubline(false, "running", 0)).toBe("Run");
  });

  it("appends · complete for every terminal status", () => {
    for (const status of ["succeeded", "failed", "cancelled", "rejected"] as const) {
      expect(statusSubline(false, status)).toBe("Run · complete");
    }
  });

  it("prefers live over complete when both apply", () => {
    expect(statusSubline(true, "succeeded")).toBe("Run · live");
  });

  it("renders neither qualifier for non-terminal, non-streaming states", () => {
    expect(statusSubline(false, "waiting")).toBe("Run");
    expect(statusSubline(false, null)).toBe("Run");
  });
});

describe("principalLine", () => {
  it("names the creator directly for user-driven triggers", () => {
    expect(principalLine("manual", "Ada Lovelace")).toBe("Ada Lovelace");
    expect(principalLine("api", "Ada Lovelace")).toBe("Ada Lovelace");
  });

  it("frames webhook and cron runs as on-behalf-of (snapshotted claims)", () => {
    expect(principalLine("webhook", "Ada Lovelace")).toBe("on behalf of Ada Lovelace");
    expect(principalLine("cron", "Ada Lovelace")).toBe("on behalf of Ada Lovelace");
  });

  it("falls back to Unknown when no creator name is recorded", () => {
    expect(principalLine("manual", null)).toBe("Unknown");
    expect(principalLine("webhook", null)).toBe("on behalf of Unknown");
  });

  it("tolerates the out-of-enum sub_workflow trigger", () => {
    expect(principalLine("sub_workflow", "Ada Lovelace")).toBe("Ada Lovelace");
  });
});

describe("deriveTimingRows", () => {
  const createdAt = 1_000_000;
  const startedAt = createdAt + 4_000;
  const completedAt = startedAt + 30_000;

  it("renders created plus a live queued row while a pending run waits to start", () => {
    const rows = deriveTimingRows({ createdAt, startedAt: null, completedAt: null }, "pending", createdAt + 30_000, "UTC");
    expect(rows.map((r) => r.key)).toEqual(["created", "queued"]);
    expect(rows[0].label).toBe("Created");
    expect(rows[0].value).toBe(formatAbsoluteTimestamp(createdAt, "UTC"));
    expect(rows[0].sub).toBe("Just now");
    expect(rows[1]).toMatchObject({ label: "Queued", value: "30.0s", sub: "elapsed" });
    expect(rows[1].tone).toBeUndefined();
  });

  it("marks the queued row as stalled strictly past the queue threshold", () => {
    const under = deriveTimingRows(
      { createdAt, startedAt: null, completedAt: null },
      "pending",
      createdAt + RUN_QUEUE_STALL_MS,
      "UTC",
    );
    expect(under[1].sub).toBe("elapsed");
    expect(under[1].tone).toBeUndefined();

    const over = deriveTimingRows(
      { createdAt, startedAt: null, completedAt: null },
      "pending",
      createdAt + RUN_QUEUE_STALL_MS + 60_000,
      "UTC",
    );
    expect(over[1]).toMatchObject({
      key: "queued",
      value: "3m",
      sub: "worker may be stalled",
      tone: "warn",
    });
  });

  it("adds no queued row for a non-pending run that never started", () => {
    for (const status of ["waiting", "cancelled", null] as const) {
      const rows = deriveTimingRows(
        { createdAt, startedAt: null, completedAt: null },
        status,
        createdAt + 30_000,
        "UTC",
      );
      expect(rows.map((r) => r.key)).toEqual(["created"]);
    }
  });

  it("clamps a skewed queued elapsed at zero", () => {
    const rows = deriveTimingRows(
      { createdAt, startedAt: null, completedAt: null },
      "pending",
      createdAt - 5_000,
      "UTC",
    );
    expect(rows[1].value).toBe("0ms");
    expect(rows[1].tone).toBeUndefined();
  });

  it("renders created, queued latency, and duration for a finished run", () => {
    const rows = deriveTimingRows({ createdAt, startedAt, completedAt }, "succeeded", completedAt + 60_000, "UTC");
    expect(rows.map((r) => r.key)).toEqual(["created", "queued", "duration"]);
    expect(rows[1].value).toBe("4.0s");
    expect(rows[1].sub).toBeNull();
    expect(rows[2].value).toBe("30.0s");
    expect(rows[2].sub).toBeNull();
  });

  it("renders a live elapsed duration with an elapsed qualifier while running", () => {
    const rows = deriveTimingRows({ createdAt, startedAt, completedAt: null }, "running", startedAt + 5_000, "UTC");
    const duration = rows.find((r) => r.key === "duration");
    expect(duration?.value).toBe("5.0s");
    expect(duration?.sub).toBe("elapsed");
  });

  it("omits the duration row for a terminal run missing completedAt", () => {
    const rows = deriveTimingRows({ createdAt, startedAt, completedAt: null }, "cancelled", startedAt + 5_000, "UTC");
    expect(rows.map((r) => r.key)).toEqual(["created", "queued"]);
  });

  it("clamps negative deltas from clock skew to zero", () => {
    const rows = deriveTimingRows(
      { createdAt, startedAt: createdAt - 2_000, completedAt: createdAt - 3_000 },
      "succeeded",
      createdAt,
      "UTC",
    );
    expect(rows[1].value).toBe("0ms");
    expect(rows[2].value).toBe("0ms");
  });
});

describe("deriveNodeCounts", () => {

  it("counts distinct nodes, not executions", () => {
    const counts = deriveNodeCounts([
      { nodeId: "loop_1", status: "succeeded" },
      { nodeId: "loop_1", status: "succeeded" },
      { nodeId: "loop_1", status: "succeeded" },
    ]);
    expect(counts).toEqual({ executed: 1, succeeded: 1, failed: 0 });
  });

  it("marks a node failed when any execution failed", () => {
    const counts = deriveNodeCounts([
      { nodeId: "agent_1", status: "succeeded" },
      { nodeId: "agent_1", status: "failed" },
    ]);
    expect(counts).toEqual({ executed: 1, succeeded: 0, failed: 1 });
  });

  it("leaves a node with a live iteration in neither bucket", () => {
    const counts = deriveNodeCounts([
      { nodeId: "agent_1", status: "succeeded" },
      { nodeId: "agent_1", status: "running" },
      { nodeId: "agent_2", status: "succeeded" },
    ]);
    expect(counts).toEqual({ executed: 2, succeeded: 1, failed: 0 });
  });
});

describe("formatNodeCounts", () => {
  it("suppresses zero succeeded/failed segments", () => {
    expect(formatNodeCounts({ executed: 0, succeeded: 0, failed: 0 })).toBe("0 executed");
    expect(formatNodeCounts({ executed: 3, succeeded: 3, failed: 0 })).toBe("3 executed · 3 succeeded");
  });

  it("joins all three segments when present", () => {
    expect(formatNodeCounts({ executed: 5, succeeded: 4, failed: 1 })).toBe(
      "5 executed · 4 succeeded · 1 failed",
    );
  });
});

describe("deriveTotalsRows", () => {
  it("omits unknown token/cost totals but always renders node counts", () => {
    const rows = deriveTotalsRows({ totalTokens: null, totalCost: null }, []);
    expect(rows.map((r) => r.key)).toEqual(["nodes"]);
    expect(rows[0].value).toBe("0 executed");
  });

  it("formats tokens and cost through the shared formatters", () => {
    const rows = deriveTotalsRows({ totalTokens: 8320, totalCost: 0.0142 }, [
      { nodeId: "agent_1", status: "succeeded" },
    ]);
    expect(rows.map((r) => r.key)).toEqual(["tokens", "cost", "nodes"]);
    expect(rows[0].value).toBe("8,320");
    expect(rows[1].value).toBe("$0.0142");
    expect(rows[2].value).toBe("1 executed · 1 succeeded");
  });
});

describe("formatRunInput", () => {
  it("hides the block for a run without input", () => {
    expect(formatRunInput(null)).toBeNull();
  });

  it("falls back to String() when the payload cannot stringify", () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    expect(formatRunInput(circular)).toBe("[object Object]");
  });
});

describe("executionRowLabel", () => {
  it("labels loop-body executions by iteration, others as run", () => {
    expect(executionRowLabel(null)).toBe("run");
    expect(executionRowLabel(0)).toBe("iteration 0");
    expect(executionRowLabel(3)).toBe("iteration 3");
  });
});

describe("attemptChipLabel", () => {
  it("renders nothing for a first attempt", () => {
    expect(attemptChipLabel(1)).toBeNull();
  });

  it("renders attempt n/3 for retries", () => {
    expect(attemptChipLabel(2)).toBe("attempt 2/3");
    expect(attemptChipLabel(3)).toBe("attempt 3/3");
  });
});

describe("isExecutionExpanded", () => {
  const none: ReadonlyMap<string, boolean> = new Map();

  it("expands only the latest execution by default", () => {
    expect(isExecutionExpanded("s3", "s3", none)).toBe(true);
    expect(isExecutionExpanded("s1", "s3", none)).toBe(false);
  });

  it("lets an explicit toggle collapse the latest", () => {
    expect(isExecutionExpanded("s3", "s3", new Map([["s3", false]]))).toBe(false);
  });

  it("lets an explicit toggle expand an older execution", () => {
    expect(isExecutionExpanded("s1", "s3", new Map([["s1", true]]))).toBe(true);
  });

  it("keeps a user-pinned earlier execution open across new arrivals", () => {
    const pinned = new Map([["s1", true]]);
    expect(isExecutionExpanded("s1", "s4", pinned)).toBe(true);
    expect(isExecutionExpanded("s4", "s4", pinned)).toBe(true);
  });
});

describe("groupNodeActions", () => {
  function action(overrides: Partial<RunStepAction> = {}): RunStepAction {
    return {
      id: "act-1",
      stepId: "s1",
      nodeId: "agent_1",
      sequence: 0,
      toolName: "send_email",
      callId: null,
      status: "succeeded",
      arguments: null,
      output: null,
      error: null,
      argumentsTruncated: false,
      outputTruncated: false,
      createdAt: 1,
      ...overrides,
    };
  }

  it("groups a node's actions by step, sequence ascending", () => {
    const groups = groupNodeActions(
      [
        action({ id: "a2", sequence: 1, toolName: "b" }),
        action({ id: "a1", sequence: 0, toolName: "a" }),
        action({ id: "a3", stepId: "s2", sequence: 0, toolName: "c" }),
      ],
      "agent_1",
    );
    expect(groups.byStepId.get("s1")?.map((a) => a.id)).toEqual(["a1", "a2"]);
    expect(groups.byStepId.get("s2")?.map((a) => a.id)).toEqual(["a3"]);
    expect(groups.orphaned).toEqual([]);
  });

  it("keeps rows from another node out", () => {
    const groups = groupNodeActions([action({ nodeId: "agent_2" })], "agent_1");
    expect(groups.byStepId.size).toBe(0);
    expect(groups.orphaned).toEqual([]);
  });

  it("collects step-less rows as orphans - their execution was discarded", () => {
    const groups = groupNodeActions(
      [
        action({ id: "a2", stepId: null, sequence: 1 }),
        action({ id: "a1", stepId: null, sequence: 0 }),
        action({ id: "a3" }),
      ],
      "agent_1",
    );
    expect(groups.orphaned.map((a) => a.id)).toEqual(["a1", "a2"]);
    expect(groups.byStepId.get("s1")?.map((a) => a.id)).toEqual(["a3"]);
  });
});
