import { describe, expect, it } from "vitest";

import { formatDurationMs } from "~/lib/workflow-view";
import type { RunStepDetail } from "~/lib/workflows.mappers";
import {
  deriveRunStall,
  deriveRunVerdict,
  machineTimeMs,
  RUN_ACTIVITY_STALL_MS,
  RUN_QUEUE_STALL_MS,
} from "./run-verdict-logic";

function step(overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "s1",
    nodeId: "n1",
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
    ...overrides,
  };
}

describe("deriveRunVerdict", () => {
  it("maps each terminal status to its verdict", () => {
    expect(deriveRunVerdict("succeeded", null, []).kind).toBe("clean");
    expect(deriveRunVerdict("waiting", null, []).kind).toBe("blocked");
    expect(deriveRunVerdict("rejected", null, []).kind).toBe("rejected");
    expect(deriveRunVerdict("cancelled", null, []).kind).toBe("cancelled");
    expect(deriveRunVerdict("running", null, []).kind).toBe("running");
    expect(deriveRunVerdict(null, null, []).kind).toBe("pending");
  });

  it("blames the engine's source node first, then the last failed step", () => {
    const fromError = deriveRunVerdict(
      "failed",
      { type: null, message: "boom", sourceNodeId: "n9" },
      [step({ id: "a", nodeId: "n1", status: "failed" })],
    );
    expect(fromError).toEqual({ kind: "failed", failedNodeId: "n9" });

    const fromSteps = deriveRunVerdict("failed", null, [
      step({ id: "a", nodeId: "n1", status: "failed" }),
      step({ id: "b", nodeId: "n2", status: "failed" }),
      step({ id: "c", nodeId: "n3", status: "succeeded" }),
    ]);
    expect(fromSteps.failedNodeId).toBe("n2");

    expect(deriveRunVerdict("failed", null, []).failedNodeId).toBeNull();
  });
});

describe("deriveRunStall", () => {
  const createdAt = 1_000_000;
  const timing = { createdAt, startedAt: null };

  it("flags a pending run stuck in queue strictly past the threshold", () => {
    expect(deriveRunStall("pending", timing, [], createdAt + RUN_QUEUE_STALL_MS + 1)).toEqual({
      kind: "queue",
      detail: "Queued for 2m - the worker may not be picking up runs",
    });
  });

  it("does not flag a pending run at or under the threshold", () => {
    expect(deriveRunStall("pending", timing, [], createdAt + RUN_QUEUE_STALL_MS)).toBeNull();
    expect(deriveRunStall("pending", timing, [], createdAt + 1_000)).toBeNull();
  });

  it("flags a running run whose last step activity is older than the threshold", () => {
    const steps = [
      step({ id: "a", startedAt: createdAt + 1_000, completedAt: createdAt + 5_000 }),
      step({ id: "b", status: "running", startedAt: createdAt + 6_000, completedAt: null }),
    ];
    const lastActivity = createdAt + 6_000;
    expect(
      deriveRunStall(
        "running",
        { createdAt, startedAt: createdAt + 500 },
        steps,
        lastActivity + RUN_ACTIVITY_STALL_MS + 1,
      ),
    ).toEqual({ kind: "activity", detail: `no step activity for ${formatDurationMs(RUN_ACTIVITY_STALL_MS + 1)}` });
    expect(
      deriveRunStall(
        "running",
        { createdAt, startedAt: createdAt + 500 },
        steps,
        lastActivity + RUN_ACTIVITY_STALL_MS,
      ),
    ).toBeNull();
  });

  it("falls back to the run startedAt when no step carries timestamps", () => {
    const startedAt = createdAt + 500;
    expect(
      deriveRunStall(
        "running",
        { createdAt, startedAt },
        [step({ id: "a" })],
        startedAt + RUN_ACTIVITY_STALL_MS + 1,
      ),
    ).toEqual({ kind: "activity", detail: `no step activity for ${formatDurationMs(RUN_ACTIVITY_STALL_MS + 1)}` });
  });

  it("counts a recorded attempt failure as activity - a retrying node is alive", () => {
    // The step row is only written when the node settles, so between attempts
    // the attempt event is the only sign of life there is.
    const startedAt = createdAt + 500;
    const retriedAt = startedAt + 130_000;
    expect(
      deriveRunStall(
        "running",
        {
          createdAt,
          startedAt,
          events: [
            {
              id: "ev-1",
              kind: "step_attempt_failed",
              actorId: null,
              actorName: null,
              nodeId: "agent_1",
              meta: { attempt: 1 },
              createdAt: retriedAt,
            },
          ],
        },
        [step({ id: "a", startedAt, completedAt: null, status: "running" })],
        retriedAt + RUN_ACTIVITY_STALL_MS,
      ),
    ).toBeNull();
  });

  it("does not warn about a node that is merely burning through its retries", () => {
    // Three 120s attempts plus 2s + 4s of backoff is a HEALTHY node, and it
    // writes no step timestamp until it settles.
    const startedAt = createdAt + 500;
    const worstCaseHealthyMs = 3 * 120_000 + 6_000;
    expect(
      deriveRunStall(
        "running",
        { createdAt, startedAt },
        [step({ id: "a", startedAt, completedAt: null, status: "running" })],
        startedAt + worstCaseHealthyMs,
      ),
    ).toBeNull();
  });

  it("never flags waiting runs - a checkpoint pause is legitimate, not stuck", () => {
    expect(
      deriveRunStall("waiting", { createdAt, startedAt: createdAt + 500 }, [], createdAt + 10 * RUN_ACTIVITY_STALL_MS),
    ).toBeNull();
  });

  it("returns null for terminal/unknown statuses and when nothing is measurable", () => {
    const late = createdAt + 10 * RUN_ACTIVITY_STALL_MS;
    expect(deriveRunStall("succeeded", timing, [], late)).toBeNull();
    expect(deriveRunStall("failed", timing, [], late)).toBeNull();
    expect(deriveRunStall(null, timing, [], late)).toBeNull();
    expect(deriveRunStall("pending", null, [], late)).toBeNull();
    // Running with neither step timestamps nor a run startedAt: nothing to measure.
    expect(deriveRunStall("running", { createdAt, startedAt: null }, [], late)).toBeNull();
  });
});

describe("machineTimeMs", () => {
  it("sums execution spans, preferring recorded durations", () => {
    const total = machineTimeMs([
      step({ id: "a", durationMs: 5_000 }),
      step({ id: "b", durationMs: null, startedAt: 1_000, completedAt: 4_000 }),
      step({ id: "c" }), // nothing measurable
    ]);
    expect(total).toBe(8_000);
  });

  it("excludes checkpoint rows and waiting executions - their span is the human wait", () => {
    const total = machineTimeMs([
      step({ id: "a", durationMs: 2_000 }),
      step({ id: "wait", nodeType: "checkpoint", durationMs: 4 * 60 * 60 * 1000 }),
      step({ id: "w2", status: "waiting", durationMs: 60_000 }),
    ]);
    expect(total).toBe(2_000);
  });

  it("returns null when nothing measurable was recorded", () => {
    expect(machineTimeMs([])).toBeNull();
    expect(machineTimeMs([step({ id: "a" })])).toBeNull();
    expect(machineTimeMs([step({ id: "w", nodeType: "checkpoint", durationMs: 10 })])).toBeNull();
  });
});
