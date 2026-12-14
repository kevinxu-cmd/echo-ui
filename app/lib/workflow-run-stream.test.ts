import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RunEvent, RunStepDetail } from "~/lib/workflows.mappers";
import {
  mapSseRunEvent,
  mapSseStepUpdate,
  parseSseDataLine,
  resetRunStreamCache,
  subscribeRunStream,
  type RunStreamHandlers,
  type SseRunEvent,
} from "./workflow-run-stream";

const RAW_EVENT = {
  id: "ev-1",
  kind: "run_cancelled",
  actor_id: "u1",
  actor_name: "Ada",
  node_id: null,
  meta: {},
  created_at: "2026-07-09T15:00:06Z",
};

const MAPPED_EVENT: RunEvent = {
  id: "ev-1",
  kind: "run_cancelled",
  actorId: "u1",
  actorName: "Ada",
  nodeId: null,
  meta: {},
  createdAt: Date.parse("2026-07-09T15:00:06Z"),
};

describe("parseSseDataLine", () => {
  it("parses a typed data: line and ignores everything else", () => {
    expect(parseSseDataLine('data: {"type":"run_event","event":{"id":"ev-1"}}')).toEqual({
      type: "run_event",
      event: { id: "ev-1" },
    });
    for (const line of ["event: message", "data:", "data: {not json", 'data: {"noType":true}', ": keepalive"]) {
      expect(parseSseDataLine(line)).toBeNull();
    }
  });
});

describe("mapSseRunEvent", () => {
  it("returns null when the frame is missing its event or required fields", () => {
    expect(mapSseRunEvent({ type: "run_event" })).toBeNull();
    const incomplete: SseRunEvent = { type: "run_event", event: { id: "ev-1", kind: "run_cancelled" } };
    expect(mapSseRunEvent(incomplete)).toBeNull();
  });
});

describe("mapSseStepUpdate step timestamps", () => {
  const previous = { startedAt: 111, completedAt: 222 } as RunStepDetail;
  it.each([
    ["parses ISO timestamps", { started_at: "2026-07-09T15:00:06Z", completed_at: "2026-07-09T15:00:09.500Z" }, null, { startedAt: Date.parse("2026-07-09T15:00:06Z"), completedAt: Date.parse("2026-07-09T15:00:09.500Z") }],
    ["keeps prior timestamps when omitted", {}, previous, { startedAt: 111, completedAt: 222 }],
    ["never wipes a known timestamp with null or garbage", { started_at: "not a date", completed_at: null }, previous, { startedAt: 111, completedAt: 222 }],
    ["stays null with nothing known", { started_at: null }, null, { startedAt: null, completedAt: null }],
  ] as const)("%s", (_name, frame, prior, expected) => {
    expect(mapSseStepUpdate({ type: "step_update", step_id: "step-1", node_id: "agent_1", ...frame }, prior)).toMatchObject(expected);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Live dispatch + replay through a mocked fetch stream
// ─────────────────────────────────────────────────────────────────────────────

function sseResponse(frames: unknown[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const frame of frames) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(frame)}\n\n`));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

function handlerSpies() {
  return {
    onRunEvent: vi.fn(),
    onDone: vi.fn(),
    onStepUpdate: vi.fn(),
  } satisfies RunStreamHandlers;
}

describe("subscribeRunStream - run_event frames", () => {
  const unsubscribes: Array<() => void> = [];

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    while (unsubscribes.length > 0) unsubscribes.pop()?.();
    vi.unstubAllGlobals();
  });

  function subscribe(runId: string, handlers: RunStreamHandlers): void {
    unsubscribes.push(subscribeRunStream(runId, handlers));
  }

  it("dispatches run_event to live subscribers, deduped by event id", async () => {
    vi.mocked(fetch).mockResolvedValue(
      sseResponse([
        { type: "run_event", event: RAW_EVENT },
        // The server replays full state on reconnect - a duplicate id must not double-fire.
        { type: "run_event", event: RAW_EVENT },
        { type: "done", status: "cancelled" },
      ]),
    );
    const handlers = handlerSpies();
    subscribe("run-1", handlers);

    await vi.waitFor(() => expect(handlers.onDone).toHaveBeenCalledWith("run-1", "cancelled"));
    expect(handlers.onRunEvent).toHaveBeenCalledTimes(1);
    expect(handlers.onRunEvent).toHaveBeenCalledWith("run-1", MAPPED_EVENT);
  });

  it("replays cached run events to a late subscriber", async () => {
    vi.mocked(fetch).mockResolvedValue(
      sseResponse([
        { type: "run_event", event: RAW_EVENT },
        { type: "done", status: "cancelled" },
      ]),
    );
    const first = handlerSpies();
    subscribe("run-2", first);
    await vi.waitFor(() => expect(first.onDone).toHaveBeenCalled());

    const late = handlerSpies();
    subscribe("run-2", late);
    expect(late.onRunEvent).toHaveBeenCalledWith("run-2", MAPPED_EVENT);
    expect(late.onDone).toHaveBeenCalledWith("run-2", "cancelled");
  });

  it("resetRunStreamCache drops cached run events", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        sseResponse([
          { type: "run_event", event: RAW_EVENT },
          { type: "done", status: "cancelled" },
        ]),
      )
      // The forced reconnect finds a rerun in flight: no events yet. A fresh
      // Response per call - a body only reads once.
      .mockImplementation(() => Promise.resolve(sseResponse([])));
    const first = handlerSpies();
    subscribe("run-3", first);
    await vi.waitFor(() => expect(first.onRunEvent).toHaveBeenCalledTimes(1));

    resetRunStreamCache("run-3");
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBeGreaterThan(1));

    const late = handlerSpies();
    subscribe("run-3", late);
    expect(late.onRunEvent).not.toHaveBeenCalled();
  });
});
