import { useEffect, useRef } from "react";
import { mapRunEvent, toTimestampOrNull } from "~/lib/workflows.mappers";
import type { RunDetail, RunEvent, RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { isTerminalRunStatus } from "~/lib/workflow-view";

export type SseStepUpdate = {
  type: "step_update";
  step_id?: string;
  node_id?: string;
  node_type?: string;
  status?: string;
  input_data?: unknown;
  output_data?: unknown;
  duration_ms?: number | null;
  token_usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
  cost?: number | null;
  drift_score?: number | null;
  error?: string | null;
  loop_index?: number | null;
  attempt?: number | null;
  started_at?: string | null;
  completed_at?: string | null;
};

export type SseRunStatus = {
  type: "run_status";
  status?: string;
  error?: Record<string, unknown> | null;
};

export type SseDone = {
  type: "done";
  status?: string;
};

export type SseRunEvent = {
  type: "run_event";
  event?: {
    id?: string;
    kind?: string;
    actor_id?: string | null;
    actor_name?: string | null;
    node_id?: string | null;
    meta?: Record<string, unknown> | null;
    created_at?: string;
  };
};

export type SseEvent = SseStepUpdate | SseRunStatus | SseDone | SseRunEvent | { type: string };

const RUN_STATUSES = new Set<WorkflowRunStatus>([
  "pending",
  "running",
  "waiting",
  "succeeded",
  "failed",
  "cancelled",
  "rejected",
]);

export function asRunStatus(value: unknown): WorkflowRunStatus | null {
  return typeof value === "string" && RUN_STATUSES.has(value as WorkflowRunStatus)
    ? (value as WorkflowRunStatus)
    : null;
}

function asStringOrNull(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function describeRunError(error: Record<string, unknown> | null | undefined): {
  message: string | null;
  nodeId: string | null;
} {
  if (!error) return { message: null, nodeId: null };
  const message = typeof error.message === "string" ? error.message : asStringOrNull(error);
  const nodeId = typeof error.source_node_id === "string" ? error.source_node_id : null;
  return { message, nodeId };
}

export function mapSseStepUpdate(
  event: SseStepUpdate,
  previous: RunStepDetail | null,
): RunStepDetail | null {
  const id = typeof event.step_id === "string" ? event.step_id : previous?.id;
  const nodeId = typeof event.node_id === "string" ? event.node_id : previous?.nodeId;
  if (!id || !nodeId) return null;

  const status = asRunStatus(event.status) ?? previous?.status ?? "pending";
  const tokenUsage =
    event.token_usage != null
      ? {
          promptTokens: Number(event.token_usage.prompt_tokens ?? 0),
          completionTokens: Number(event.token_usage.completion_tokens ?? 0),
        }
      : (previous?.tokenUsage ?? null);

  const hasInput = "input_data" in event;
  const hasOutput = "output_data" in event;
  const hasError = "error" in event;

  return {
    id,
    nodeId,
    nodeType:
      typeof event.node_type === "string" && event.node_type.length > 0
        ? event.node_type
        : (previous?.nodeType ?? "agent"),
    agentId: previous?.agentId ?? null,
    agentName: previous?.agentName ?? null,
    status,
    inputData: hasInput ? asStringOrNull(event.input_data) : (previous?.inputData ?? null),
    outputData: hasOutput ? asStringOrNull(event.output_data) : (previous?.outputData ?? null),
    // Not on SSE frame — arrives only via step reconcile fetch.
    model: previous?.model ?? null,
    routedTo: previous?.routedTo ?? null,
    loopIndex:
      typeof event.loop_index === "number" ? event.loop_index : (previous?.loopIndex ?? null),
    attempt: typeof event.attempt === "number" ? event.attempt : (previous?.attempt ?? 1),
    error: hasError ? asStringOrNull(event.error) : (previous?.error ?? null),
    tokenUsage,
    cost: typeof event.cost === "number" ? event.cost : (previous?.cost ?? null),
    driftScore:
      typeof event.drift_score === "number" ? event.drift_score : (previous?.driftScore ?? null),
    driftFsmState: previous?.driftFsmState ?? null,
    startedAt: toTimestampOrNull(event.started_at) ?? previous?.startedAt ?? null,
    completedAt: toTimestampOrNull(event.completed_at) ?? previous?.completedAt ?? null,
    durationMs:
      typeof event.duration_ms === "number" ? event.duration_ms : (previous?.durationMs ?? null),
  };
}

export function mapSseRunEvent(frame: SseRunEvent): RunEvent | null {
  const e = frame.event;
  if (
    e == null ||
    typeof e.id !== "string" ||
    typeof e.kind !== "string" ||
    typeof e.created_at !== "string"
  ) {
    return null;
  }
  return mapRunEvent({
    id: e.id,
    kind: e.kind,
    actor_id: e.actor_id ?? null,
    actor_name: e.actor_name ?? null,
    node_id: e.node_id ?? null,
    meta: e.meta ?? {},
    created_at: e.created_at,
  });
}

export function parseSseDataLine(line: string): SseEvent | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload) return null;
  try {
    const parsed = JSON.parse(payload) as SseEvent;
    if (parsed && typeof parsed === "object" && "type" in parsed) return parsed;
  } catch {
    return null;
  }
  return null;
}

export function stepsFromMap(map: Map<string, RunStepDetail>): RunStepDetail[] {
  return Array.from(map.values());
}

export function seedStepMap(detail: RunDetail | null | undefined): Map<string, RunStepDetail> {
  const map = new Map<string, RunStepDetail>();
  if (!detail) return map;
  for (const step of detail.steps) map.set(step.id, step);
  return map;
}

export type RunStreamState = { streaming: boolean; error: string | null };

export type RunStatusMeta = { error: string | null; errorNodeId: string | null };

export type RunStreamHandlers = {
  onStepUpdate?: (runId: string, step: RunStepDetail) => void;
  onSteps?: (runId: string, steps: RunStepDetail[]) => void;
  onRunStatus?: (runId: string, status: WorkflowRunStatus, meta: RunStatusMeta) => void;
  onDone?: (runId: string, status: WorkflowRunStatus) => void;
  onStreamState?: (runId: string, state: RunStreamState) => void;
  onRunEvent?: (runId: string, event: RunEvent) => void;
};

export type SubscribeRunStreamOptions = {
  seed?: RunDetail | null;
};

export const MAX_STREAM_RECONNECTS = 5;
export const STREAM_RECONNECT_DELAY_MS = 2000;

type RunStreamEntry = {
  runId: string;
  listeners: Set<RunStreamHandlers>;
  stepMap: Map<string, RunStepDetail>;
  events: RunEvent[];
  runStatus: WorkflowRunStatus | null;
  runError: string | null;
  runErrorNodeId: string | null;
  doneStatus: WorkflowRunStatus | null;
  sawTerminal: boolean;
  streaming: boolean;
  streamError: string | null;
  closed: boolean;
  abort: AbortController;
  reconnectAttempts: number;
  reconnectTimer: number | undefined;
};

const runStreams = new Map<string, RunStreamEntry>();

function emitStreamState(entry: RunStreamEntry) {
  const state: RunStreamState = { streaming: entry.streaming, error: entry.streamError };
  for (const listener of [...entry.listeners]) listener.onStreamState?.(entry.runId, state);
}

function handleEvent(entry: RunStreamEntry, event: SseEvent) {
  if (event.type === "step_update") {
    const update = event as SseStepUpdate;
    const prev =
      typeof update.step_id === "string" ? (entry.stepMap.get(update.step_id) ?? null) : null;
    const mapped = mapSseStepUpdate(update, prev);
    if (!mapped) return;
    entry.stepMap.set(mapped.id, mapped);
    const steps = stepsFromMap(entry.stepMap);
    for (const listener of [...entry.listeners]) {
      listener.onStepUpdate?.(entry.runId, mapped);
      listener.onSteps?.(entry.runId, steps);
    }
    return;
  }
  if (event.type === "run_event") {
    const mapped = mapSseRunEvent(event as SseRunEvent);
    if (!mapped || entry.events.some((e) => e.id === mapped.id)) return;
    entry.events.push(mapped);
    for (const listener of [...entry.listeners]) listener.onRunEvent?.(entry.runId, mapped);
    return;
  }
  if (event.type === "run_status") {
    const status = asRunStatus((event as SseRunStatus).status);
    if (!status) return;
    if (isTerminalRunStatus(status)) entry.sawTerminal = true;
    const { message, nodeId } = describeRunError((event as SseRunStatus).error);
    entry.runStatus = status;
    entry.runError = message;
    entry.runErrorNodeId = nodeId;
    for (const listener of [...entry.listeners]) {
      listener.onRunStatus?.(entry.runId, status, { error: message, errorNodeId: nodeId });
    }
    return;
  }
  if (event.type === "done") {
    const status = asRunStatus((event as SseDone).status) ?? "succeeded";
    entry.sawTerminal = true;
    entry.runStatus = status;
    entry.doneStatus = status;
    for (const listener of [...entry.listeners]) listener.onDone?.(entry.runId, status);
  }
}

/** Bring a late subscriber up to date from the shared cache, in the same
 *  order a fresh server connect replays: steps, then run_status, then done. */
function replayTo(entry: RunStreamEntry, listener: RunStreamHandlers) {
  listener.onStreamState?.(entry.runId, { streaming: entry.streaming, error: entry.streamError });
  if (entry.stepMap.size > 0) {
    const steps = stepsFromMap(entry.stepMap);
    for (const step of steps) listener.onStepUpdate?.(entry.runId, step);
    listener.onSteps?.(entry.runId, steps);
  }
  for (const event of entry.events) listener.onRunEvent?.(entry.runId, event);
  if (entry.runStatus) {
    listener.onRunStatus?.(entry.runId, entry.runStatus, {
      error: entry.runError,
      errorNodeId: entry.runErrorNodeId,
    });
  }
  if (entry.doneStatus) listener.onDone?.(entry.runId, entry.doneStatus);
}

async function consume(entry: RunStreamEntry) {
  // A superseded consume (via resetRunStreamCache) must not touch entry state.
  const abort = entry.abort;
  entry.reconnectTimer = undefined;
  entry.streaming = true;
  entry.streamError = null;
  emitStreamState(entry);

  try {
    const response = await fetch(
      `/api/workflow-run-events?runId=${encodeURIComponent(entry.runId)}`,
      {
        method: "GET",
        headers: { Accept: "text/event-stream" },
        signal: abort.signal,
      },
    );

    if (!response.ok) {
      let message = "Failed to open execution stream.";
      try {
        const body = (await response.json()) as { error?: string };
        if (body.error) message = body.error;
      } catch {
        // ignore
      }
      if (!entry.closed && entry.abort === abort) {
        entry.streaming = false;
        entry.streamError = message;
        emitStreamState(entry);
      }
      return;
    }

    const reader = response.body?.getReader();
    if (!reader) {
      if (!entry.closed && entry.abort === abort) {
        entry.streaming = false;
        entry.streamError = "Streaming is not supported in this browser.";
        emitStreamState(entry);
      }
      return;
    }

    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        const rawEvent = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        for (const line of rawEvent.split("\n")) {
          const event = parseSseDataLine(line);
          if (event) handleEvent(entry, event);
        }
        boundary = buffer.indexOf("\n\n");
      }

      if (done) {
        const tail = buffer.trim();
        if (tail) {
          for (const line of tail.split("\n")) {
            const event = parseSseDataLine(line);
            if (event) handleEvent(entry, event);
          }
        }
        break;
      }
    }
  } catch (err) {
    if (
      entry.closed ||
      entry.abort !== abort ||
      (err instanceof DOMException && err.name === "AbortError")
    ) {
      return;
    }
    entry.streamError = err instanceof Error ? err.message : "Execution stream interrupted.";
  } finally {
    if (!entry.closed && entry.abort === abort && entry.streaming) {
      entry.streaming = false;
      emitStreamState(entry);
    }
  }
  // Reconnect on non-terminal stream end (proxy timeout / worker restart).
  if (!entry.closed && entry.abort === abort && !entry.sawTerminal) {
    if (entry.reconnectAttempts < MAX_STREAM_RECONNECTS) {
      entry.reconnectAttempts += 1;
      entry.reconnectTimer = window.setTimeout(() => void consume(entry), STREAM_RECONNECT_DELAY_MS);
    } else {
      entry.streamError = "Live updates disconnected. Refresh to catch up.";
      emitStreamState(entry);
    }
  }
}

export function subscribeRunStream(
  runId: string,
  handlers: RunStreamHandlers,
  opts?: SubscribeRunStreamOptions,
): () => void {
  if (typeof window === "undefined") return () => {};

  let entry = runStreams.get(runId);
  if (entry) {
    entry.listeners.add(handlers);
    replayTo(entry, handlers);
    if (!entry.streaming && !entry.sawTerminal && entry.reconnectTimer == null) {
      entry.reconnectAttempts = 0;
      void consume(entry);
    }
  } else {
    const seeded = opts?.seed && opts.seed.id === runId ? opts.seed : null;
    entry = {
      runId,
      listeners: new Set([handlers]),
      stepMap: seedStepMap(seeded),
      events: seeded != null ? [...seeded.events] : [],
      runStatus: seeded?.status ?? null,
      runError: seeded?.error ?? null,
      runErrorNodeId: null,
      doneStatus: null,
      sawTerminal: seeded != null && isTerminalRunStatus(seeded.status),
      streaming: false,
      streamError: null,
      closed: false,
      abort: new AbortController(),
      reconnectAttempts: 0,
      reconnectTimer: undefined,
    };
    runStreams.set(runId, entry);
    if (entry.sawTerminal) {
      handlers.onStreamState?.(runId, { streaming: false, error: null });
    } else {
      void consume(entry);
    }
  }

  const subscribed = entry;
  return () => {
    if (!subscribed.listeners.delete(handlers)) return;
    if (subscribed.listeners.size > 0) return;
    subscribed.closed = true;
    if (subscribed.reconnectTimer != null) window.clearTimeout(subscribed.reconnectTimer);
    subscribed.abort.abort();
    if (runStreams.get(runId) === subscribed) runStreams.delete(runId);
  };
}

// Force-reconnect after a checkpoint rerun: the server DELETEs step rows
// with no SSE signal, so the stale cache must be purged.
export function resetRunStreamCache(runId: string): void {
  if (typeof window === "undefined") return;
  const entry = runStreams.get(runId);
  if (!entry) return;
  entry.stepMap.clear();
  entry.events = [];
  entry.runStatus = null;
  entry.runError = null;
  entry.runErrorNodeId = null;
  entry.doneStatus = null;
  entry.sawTerminal = false;
  if (entry.reconnectTimer != null) {
    window.clearTimeout(entry.reconnectTimer);
    entry.reconnectTimer = undefined;
  }
  // Swap BEFORE aborting so the dying consume sees itself superseded.
  const stale = entry.abort;
  entry.abort = new AbortController();
  entry.reconnectAttempts = 0;
  stale.abort();
  void consume(entry);
}

export function useRunEventStream(
  runId: string | null,
  handlers: RunStreamHandlers,
  options?: { seed?: RunDetail | null },
): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const seedRef = useRef(options?.seed ?? null);
  seedRef.current = options?.seed ?? null;

  useEffect(() => {
    if (!runId) return;
    const forward: RunStreamHandlers = {
      onStepUpdate: (id, step) => handlersRef.current.onStepUpdate?.(id, step),
      onSteps: (id, steps) => handlersRef.current.onSteps?.(id, steps),
      onRunStatus: (id, status, meta) => handlersRef.current.onRunStatus?.(id, status, meta),
      onDone: (id, status) => handlersRef.current.onDone?.(id, status),
      onStreamState: (id, state) => handlersRef.current.onStreamState?.(id, state),
      onRunEvent: (id, event) => handlersRef.current.onRunEvent?.(id, event),
    };
    return subscribeRunStream(runId, forward, { seed: seedRef.current });
  }, [runId]);
}
