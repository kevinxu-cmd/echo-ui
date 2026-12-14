import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resetRunStreamCache, subscribeRunStream } from "~/lib/workflow-run-stream";
import type { RunStreamHandlers } from "~/lib/workflow-run-stream";
import type { RunDetail, RunEvent, RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";

import { MAX_OPEN_RUN_TABS, useRunTabs } from "./use-run-tabs";

vi.mock("~/lib/workflow-run-stream", () => ({
  subscribeRunStream: vi.fn(),
  resetRunStreamCache: vi.fn(),
}));

const subscribeMock = vi.mocked(subscribeRunStream);

type Subscription = {
  runId: string;
  handlers: RunStreamHandlers;
  seed: RunDetail | null;
  unsubscribe: ReturnType<typeof vi.fn>;
};

let subscriptions: Subscription[] = [];

function activeSubscriptions(): Subscription[] {
  return subscriptions.filter((s) => !s.unsubscribe.mock.calls.length);
}

function makeStep(id: string, nodeId: string, overrides: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id,
    nodeId,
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

function makeDetail(
  runId: string,
  status: WorkflowRunStatus,
  steps: RunStepDetail[] = [],
): RunDetail {
  return {
    id: runId,
    workflowId: "wf-1",
    runNumber: 1,
    workflowName: "Test workflow",
    versionId: "ver-1",
    versionNumber: 4,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status,
    triggerType: "manual",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: null,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: "Jordan",
    createdAt: 1700000000000,
    startedAt: null,
    completedAt: null,
    steps,
    events: [],
    actions: [],
  };
}

function makeRunEvent(id: string, overrides: Partial<RunEvent> = {}): RunEvent {
  return {
    id,
    kind: "run_cancelled",
    actorId: "user-1",
    actorName: "Jordan",
    nodeId: null,
    meta: {},
    createdAt: 1700000001000,
    ...overrides,
  };
}

async function flush() {
  await act(async () => {});
}

beforeEach(() => {
  subscriptions = [];
  subscribeMock.mockReset();
  subscribeMock.mockImplementation((runId, handlers, opts) => {
    const subscription: Subscription = {
      runId,
      handlers,
      seed: opts?.seed ?? null,
      unsubscribe: vi.fn(),
    };
    subscriptions.push(subscription);
    return subscription.unsubscribe;
  });
});

describe("useRunTabs", () => {
  it("opens a tab, seeds it from fetchRunDetail, and activates it", async () => {
    const step = makeStep("s1", "n1", { status: "running" });
    const detail = makeDetail("r1", "running", [step]);
    const fetchRunDetail = vi.fn().mockResolvedValue(detail);
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    expect(result.current.activeRunId).toBe("r1");
    expect(result.current.tabs).toHaveLength(1);
    expect(result.current.activeTab?.detail).toBeNull();
    expect(result.current.activeTab?.loadFailed).toBe(false);

    await flush();
    expect(fetchRunDetail).toHaveBeenCalledTimes(1);
    expect(fetchRunDetail).toHaveBeenCalledWith("r1");
    const tab = result.current.activeTab!;
    expect(tab.detail).toBe(detail);
    expect(tab.steps).toEqual([step]);
    expect(tab.status).toBe("running");
    expect(tab.runError).toBeNull();
    expect(tab.loadFailed).toBe(false);
  });

  it.each([
    ["returns null", () => Promise.resolve(null)],
    ["rejects", () => Promise.reject(new Error("boom"))],
  ])("marks the tab loadFailed and never subscribes it when the seed fetch %s", async (_label, seed) => {
    const fetchRunDetail = vi.fn().mockImplementation(seed);
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();

    expect(result.current.activeTab?.loadFailed).toBe(true);
    expect(subscribeMock).not.toHaveBeenCalled();
  });

  it("re-activates without refetching when opening an already-open run", async () => {
    const fetchRunDetail = vi
      .fn()
      .mockImplementation((runId: string) => Promise.resolve(makeDetail(runId, "running")));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    act(() => result.current.openRun("r2"));
    await flush();
    expect(result.current.activeRunId).toBe("r2");

    act(() => result.current.openRun("r1"));
    expect(result.current.activeRunId).toBe("r1");
    expect(result.current.tabs).toHaveLength(2);
    expect(fetchRunDetail).toHaveBeenCalledTimes(2);
  });

  it("subscribes only the active tab and moves the subscription on activation", async () => {
    const fetchRunDetail = vi
      .fn()
      .mockImplementation((runId: string) => Promise.resolve(makeDetail(runId, "running")));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    expect(activeSubscriptions().map((s) => s.runId)).toEqual(["r1"]);
    expect(subscriptions[0].seed?.id).toBe("r1");

    act(() => result.current.openRun("r2"));
    await flush();
    expect(subscriptions[0].unsubscribe).toHaveBeenCalledOnce();
    expect(activeSubscriptions().map((s) => s.runId)).toEqual(["r2"]);

    act(() => result.current.activateRun("r1"));
    expect(activeSubscriptions().map((s) => s.runId)).toEqual(["r1"]);
  });

  it("does not subscribe a tab seeded with a terminal run, even on activation", async () => {
    const fetchRunDetail = vi.fn().mockResolvedValue(makeDetail("r1", "succeeded"));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    act(() => result.current.activateRun("r1"));
    expect(subscribeMock).not.toHaveBeenCalled();
  });

  it("merges step updates by stepId, preserving GET-only fields the SSE defaults would wipe", async () => {
    const seeded = makeStep("s1", "n1", {
      status: "running",
      loopIndex: 2,
      attempt: 3,
      startedAt: 111,
      routedTo: ["n2"],
    });
    const fetchRunDetail = vi.fn().mockResolvedValue(makeDetail("r1", "running", [seeded]));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    const { handlers } = subscriptions[0];

    act(() =>
      handlers.onStepUpdate?.(
        "r1",
        makeStep("s1", "n1", { status: "succeeded", loopIndex: null, attempt: 1, startedAt: null }),
      ),
    );
    const merged = result.current.activeTab!.steps[0];
    expect(merged.status).toBe("succeeded");
    expect(merged.loopIndex).toBe(2);
    expect(merged.attempt).toBe(3);
    expect(merged.startedAt).toBe(111);
    expect(merged.routedTo).toEqual(["n2"]);

    act(() => handlers.onStepUpdate?.("r1", makeStep("s2", "n2", { status: "running" })));
    expect(result.current.activeTab!.steps.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(result.current.activeTab!.steps[1].loopIndex).toBeNull();
    expect(result.current.activeTab!.steps[1].attempt).toBe(1);
  });

  it("appends stream run events to the tab detail, deduping by event id", async () => {
    const fetchRunDetail = vi.fn().mockResolvedValue(makeDetail("r1", "running"));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    const { handlers } = subscriptions[0];

    const event = makeRunEvent("ev-1");
    act(() => handlers.onRunEvent?.("r1", event));
    // The manager replays cached events on re-attach - the tab must not double them.
    act(() => handlers.onRunEvent?.("r1", event));
    act(() => handlers.onRunEvent?.("r1", makeRunEvent("ev-2", { kind: "run_enqueued" })));

    expect(result.current.activeTab!.detail!.events.map((e) => e.id)).toEqual(["ev-1", "ev-2"]);
  });

  it("routes step updates and run events to the tab named by the runId argument, not the active tab", async () => {
    const fetchRunDetail = vi
      .fn()
      .mockImplementation((runId: string) => Promise.resolve(makeDetail(runId, "running")));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    act(() => result.current.openRun("r2"));
    await flush();

    const r1Handlers = subscriptions[0].handlers;
    act(() => r1Handlers.onRunEvent?.("r1", makeRunEvent("ev-1")));
    act(() => r1Handlers.onStepUpdate?.("r1", makeStep("late", "n1")));
    const r1Tab = result.current.tabs.find((t) => t.runId === "r1")!;
    const r2Tab = result.current.tabs.find((t) => t.runId === "r2")!;
    expect(r1Tab.detail!.events.map((e) => e.id)).toEqual(["ev-1"]);
    expect(r1Tab.steps.map((s) => s.id)).toEqual(["late"]);
    expect(r2Tab.detail!.events).toEqual([]);
    expect(r2Tab.steps).toEqual([]);
  });

  it("unsubscribes on terminal transition and does ONE reconciling refetch replacing state wholesale", async () => {
    const liveDetail = makeDetail("r1", "running", [makeStep("s1", "n1", { status: "running" })]);
    const finalSteps = [
      makeStep("s1", "n1", { status: "succeeded", startedAt: 1, completedAt: 2, durationMs: 1 }),
      makeStep("s2", "n2", { status: "succeeded", loopIndex: 0 }),
    ];
    const finalDetail = makeDetail("r1", "succeeded", finalSteps);
    const fetchRunDetail = vi
      .fn()
      .mockResolvedValueOnce(liveDetail)
      .mockResolvedValue(finalDetail);
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    const subscription = subscriptions[0];

    act(() => {
      subscription.handlers.onRunStatus?.("r1", "succeeded", { error: null, errorNodeId: null });
      subscription.handlers.onDone?.("r1", "succeeded");
    });
    await flush();

    expect(fetchRunDetail).toHaveBeenCalledTimes(2);
    expect(subscription.unsubscribe).toHaveBeenCalled();
    const tab = result.current.activeTab!;
    expect(tab.detail).toBe(finalDetail);
    expect(tab.steps).toEqual(finalSteps);
    expect(tab.status).toBe("succeeded");
    expect(tab.streaming).toBe(false);
  });

  it("reseedRun hard-replaces state and resubscribes without seeding the stale detail", async () => {
    const waitingDetail = makeDetail("r1", "waiting", [
      makeStep("s1", "n1"),
      makeStep("s2", "n2", { status: "waiting" }),
    ]);
    const rerunDetail = makeDetail("r1", "running", [makeStep("s3", "n1", { status: "running" })]);
    const fetchRunDetail = vi
      .fn()
      .mockResolvedValueOnce(waitingDetail)
      .mockResolvedValue(rerunDetail);
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    expect(subscriptions).toHaveLength(1);

    act(() => result.current.reseedRun("r1"));
    expect(subscriptions[0].unsubscribe).toHaveBeenCalledOnce();
    expect(subscriptions).toHaveLength(2);
    expect(subscriptions[1].seed).toBeNull();
    // A concurrent subscriber (the docked trace) can keep the shared entry
    // alive across our resubscribe - the manager cache must be purged too.
    expect(resetRunStreamCache).toHaveBeenCalledWith("r1");

    await flush();
    const tab = result.current.activeTab!;
    expect(tab.detail).toBe(rerunDetail);
    expect(tab.steps).toEqual(rerunDetail.steps);
    expect(tab.status).toBe("running");
  });

  it("reconciles again after a reseed when the rerun reaches terminal", async () => {
    const waitingDetail = makeDetail("r1", "waiting");
    const rerunDetail = makeDetail("r1", "running");
    const finalDetail = makeDetail("r1", "succeeded");
    const fetchRunDetail = vi
      .fn()
      .mockResolvedValueOnce(waitingDetail)
      .mockResolvedValueOnce(rerunDetail)
      .mockResolvedValue(finalDetail);
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    act(() => result.current.reseedRun("r1"));
    await flush();

    const live = activeSubscriptions()[0];
    act(() => live.handlers.onDone?.("r1", "succeeded"));
    await flush();
    expect(fetchRunDetail).toHaveBeenCalledTimes(3);
    expect(result.current.activeTab!.detail).toBe(finalDetail);
  });

  it("keeps existing data and appends a warn note when the reconciling refetch fails", async () => {
    const liveDetail = makeDetail("r1", "running", [makeStep("s1", "n1")]);
    const fetchRunDetail = vi.fn().mockResolvedValueOnce(liveDetail).mockResolvedValue(null);
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    act(() => subscriptions[0].handlers.onDone?.("r1", "succeeded"));
    await flush();

    const tab = result.current.activeTab!;
    expect(tab.loadFailed).toBe(false);
    expect(tab.detail).toBe(liveDetail);
    expect(tab.streamNotes.some((n) => n.level === "warn" && n.kind === "run")).toBe(true);
  });

  it("caps open tabs at the maximum by evicting the oldest non-active tab", async () => {
    const fetchRunDetail = vi
      .fn()
      .mockImplementation((runId: string) => Promise.resolve(makeDetail(runId, "succeeded")));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    for (let i = 1; i <= MAX_OPEN_RUN_TABS + 1; i++) {
      act(() => result.current.openRun(`r${i}`));
      await flush();
    }

    expect(result.current.tabs).toHaveLength(MAX_OPEN_RUN_TABS);
    expect(result.current.tabs.map((t) => t.runId)).toEqual(
      Array.from({ length: MAX_OPEN_RUN_TABS }, (_, i) => `r${i + 2}`),
    );
    expect(result.current.activeRunId).toBe(`r${MAX_OPEN_RUN_TABS + 1}`);
  });

  it("closing the active tab activates its right neighbor, else the left one, else none", async () => {
    const fetchRunDetail = vi
      .fn()
      .mockImplementation((runId: string) => Promise.resolve(makeDetail(runId, "succeeded")));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    for (const runId of ["r1", "r2", "r3"]) {
      act(() => result.current.openRun(runId));
      await flush();
    }

    act(() => result.current.activateRun("r2"));
    act(() => result.current.closeRun("r2"));
    expect(result.current.activeRunId).toBe("r3");

    act(() => result.current.closeRun("r1"));
    expect(result.current.activeRunId).toBe("r3");

    act(() => result.current.closeRun("r3"));
    expect(result.current.activeRunId).toBeNull();
    expect(result.current.tabs).toEqual([]);
  });

  it("appends run notes for live status transitions, once per transition", async () => {
    const fetchRunDetail = vi.fn().mockResolvedValue(makeDetail("r1", "running"));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    const { handlers } = subscriptions[0];

    act(() => handlers.onRunStatus?.("r1", "waiting", { error: null, errorNodeId: null }));
    act(() => handlers.onRunStatus?.("r1", "waiting", { error: null, errorNodeId: null }));

    const notes = result.current.activeTab!.streamNotes;
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ kind: "run", level: "info" });
  });

  it("appends stream notes for interruptions and for the stream giving up, without duplicates", async () => {
    const fetchRunDetail = vi.fn().mockResolvedValue(makeDetail("r1", "running"));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    const { handlers } = subscriptions[0];

    act(() => handlers.onStreamState?.("r1", { streaming: true, error: null }));
    expect(result.current.activeTab!.streaming).toBe(true);

    act(() => handlers.onStreamState?.("r1", { streaming: false, error: "network hiccup" }));
    expect(result.current.activeTab!.streaming).toBe(false);
    expect(result.current.activeTab!.streamNotes).toHaveLength(1);
    expect(result.current.activeTab!.streamNotes[0]).toMatchObject({ kind: "stream", level: "warn" });

    const gaveUp = { streaming: false, error: "Live updates disconnected. Refresh to catch up." };
    act(() => handlers.onStreamState?.("r1", gaveUp));
    act(() => handlers.onStreamState?.("r1", gaveUp));
    const notes = result.current.activeTab!.streamNotes;
    expect(notes).toHaveLength(2);
    expect(notes[1]).toMatchObject({ kind: "stream", level: "error" });
  });

  it("does not add an interruption note when the stream closes after a terminal status", async () => {
    const fetchRunDetail = vi
      .fn()
      .mockResolvedValueOnce(makeDetail("r1", "running"))
      .mockResolvedValue(makeDetail("r1", "succeeded"));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    const { handlers } = subscriptions[0];

    act(() => handlers.onStreamState?.("r1", { streaming: true, error: null }));
    act(() => handlers.onRunStatus?.("r1", "succeeded", { error: null, errorNodeId: null }));
    act(() => handlers.onStreamState?.("r1", { streaming: false, error: null }));
    await flush();

    const streamNotes = result.current.activeTab!.streamNotes.filter((n) => n.kind === "stream");
    expect(streamNotes).toEqual([]);
  });

  it("captures the run error from a terminal run_status event", async () => {
    const fetchRunDetail = vi.fn().mockResolvedValue(makeDetail("r1", "running"));
    const { result } = renderHook(() => useRunTabs({ fetchRunDetail }));

    act(() => result.current.openRun("r1"));
    await flush();
    act(() =>
      subscriptions[0].handlers.onRunStatus?.("r1", "failed", {
        error: "Agent exploded",
        errorNodeId: "n2",
      }),
    );

    expect(result.current.activeTab!.runError).toEqual({
      type: null,
      message: "Agent exploded",
      sourceNodeId: "n2",
    });
    await flush();
  });
});
