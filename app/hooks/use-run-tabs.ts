import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { resetRunStreamCache, subscribeRunStream } from "~/lib/workflow-run-stream";
import type { RunStreamHandlers } from "~/lib/workflow-run-stream";
import { isTerminalRunStatus } from "~/lib/workflow-view";
import type {
  RunDetail,
  RunStepDetail,
  WorkflowRunError,
  WorkflowRunStatus,
} from "~/lib/workflows.mappers";

export type StreamNote = {
  id: string;
  ts: number;
  // `governance` notes get special console treatment and are excluded from the Errors filter.
  kind: "stream" | "run" | "governance";
  level: "info" | "warn" | "error";
  text: string;
};

export type RunTab = {
  runId: string;
  detail: RunDetail | null;
  steps: RunStepDetail[];
  status: WorkflowRunStatus | null;
  runError: WorkflowRunError | null;
  streaming: boolean;
  loadFailed: boolean;
  streamNotes: StreamNote[];
};

export const MAX_OPEN_RUN_TABS = 8;
export const MAX_STREAM_NOTES = 200;

const RECONNECTING_TEXT = "Live updates interrupted - reconnecting...";
const GAVE_UP_TEXT = "Live updates disconnected. Refresh to reconnect.";
const GAVE_UP_SIGNAL = "Live updates disconnected";
const REFRESH_FAILED_TEXT = "Could not refresh run details.";

const RUN_STATUS_NOTE_TEXT: Record<WorkflowRunStatus, string> = {
  pending: "Run queued",
  running: "Run started",
  waiting: "Run waiting - checkpoint approval required",
  succeeded: "Run succeeded",
  failed: "Run failed",
  cancelled: "Run cancelled",
  rejected: "Run rejected - checkpoint declined",
};

type RunTabsState = {
  tabs: RunTab[];
  activeRunId: string | null;
  // Bumped by reseedRun to force stream resubscribe, purging stale cache.
  streamEpochs: Record<string, number>;
};

function emptyTab(runId: string): RunTab {
  return {
    runId,
    detail: null,
    steps: [],
    status: null,
    runError: null,
    streaming: false,
    loadFailed: false,
    streamNotes: [],
  };
}

// SSE omits GET-only fields; keep previous values when incoming has defaults.
function mergeStep(previous: RunStepDetail, incoming: RunStepDetail): RunStepDetail {
  return {
    ...incoming,
    loopIndex: incoming.loopIndex ?? previous.loopIndex,
    attempt: Math.max(incoming.attempt, previous.attempt),
    startedAt: incoming.startedAt ?? previous.startedAt,
    completedAt: incoming.completedAt ?? previous.completedAt,
    routedTo: incoming.routedTo ?? previous.routedTo,
    agentId: incoming.agentId ?? previous.agentId,
    agentName: incoming.agentName ?? previous.agentName,
  };
}

function withNote(tab: RunTab, note: StreamNote): RunTab {
  return { ...tab, streamNotes: [...tab.streamNotes, note].slice(-MAX_STREAM_NOTES) };
}

export function useRunTabs({
  fetchRunDetail,
  canStreamRun,
}: {
  fetchRunDetail: (runId: string) => Promise<RunDetail | null>;
  canStreamRun?: (detail: RunDetail) => boolean;
}): {
  tabs: RunTab[];
  activeRunId: string | null;
  activeTab: RunTab | null;
  openRun: (runId: string) => void;
  closeRun: (runId: string) => void;
  activateRun: (runId: string) => void;
  reseedRun: (runId: string) => void;
  addNote: (
    runId: string,
    note: { kind: StreamNote["kind"]; level: StreamNote["level"]; text: string },
  ) => void;
} {
  const [state, setState] = useState<RunTabsState>({
    tabs: [],
    activeRunId: null,
    streamEpochs: {},
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  const fetchRunDetailRef = useRef(fetchRunDetail);
  fetchRunDetailRef.current = fetchRunDetail;

  const noteSeqRef = useRef(0);
  const reconciledRef = useRef(new Set<string>());
  const fetchTokensRef = useRef(new Map<string, number>());
  // Mid-reseed runs must not seed the shared cache with stale detail.
  const reseedingRef = useRef(new Set<string>());

  const makeNote = useCallback(
    (kind: StreamNote["kind"], level: StreamNote["level"], text: string): StreamNote => ({
      id: `run-note-${++noteSeqRef.current}`,
      ts: Date.now(),
      kind,
      level,
      text,
    }),
    [],
  );

  const updateTab = useCallback((runId: string, fn: (tab: RunTab) => RunTab) => {
    setState((prev) => {
      const index = prev.tabs.findIndex((t) => t.runId === runId);
      if (index < 0) return prev;
      const next = fn(prev.tabs[index]);
      if (next === prev.tabs[index]) return prev;
      const tabs = prev.tabs.slice();
      tabs[index] = next;
      return { ...prev, tabs };
    });
  }, []);

  const loadRun = useCallback(
    async (runId: string, failMode: "loadFailed" | "note") => {
      const token = (fetchTokensRef.current.get(runId) ?? 0) + 1;
      fetchTokensRef.current.set(runId, token);
      let detail: RunDetail | null = null;
      try {
        detail = await fetchRunDetailRef.current(runId);
      } catch {
        detail = null;
      }
      reseedingRef.current.delete(runId);
      if (fetchTokensRef.current.get(runId) !== token) return;
      if (detail == null) {
        if (failMode === "loadFailed") {
          updateTab(runId, (tab) => ({ ...tab, loadFailed: true }));
        } else {
          updateTab(runId, (tab) => withNote(tab, makeNote("run", "warn", REFRESH_FAILED_TEXT)));
        }
        return;
      }
      const resolved = detail;
      updateTab(runId, (tab) => ({
        ...tab,
        detail: resolved,
        steps: resolved.steps,
        status: resolved.status,
        runError: resolved.runError,
        loadFailed: false,
      }));
    },
    [makeNote, updateTab],
  );

  const reconcile = useCallback(
    (runId: string) => {
      if (reconciledRef.current.has(runId)) return;
      reconciledRef.current.add(runId);
      void loadRun(runId, "note");
    },
    [loadRun],
  );

  const cleanupRun = useCallback((runId: string) => {
    reconciledRef.current.delete(runId);
    fetchTokensRef.current.delete(runId);
    reseedingRef.current.delete(runId);
  }, []);

  const activateRun = useCallback((runId: string) => {
    setState((prev) =>
      prev.activeRunId !== runId && prev.tabs.some((t) => t.runId === runId)
        ? { ...prev, activeRunId: runId }
        : prev,
    );
  }, []);

  const openRun = useCallback(
    (runId: string) => {
      const current = stateRef.current;
      if (current.tabs.some((t) => t.runId === runId)) {
        activateRun(runId);
        return;
      }
      const evicted =
        current.tabs.length >= MAX_OPEN_RUN_TABS
          ? (current.tabs.find((t) => t.runId !== current.activeRunId)?.runId ?? null)
          : null;
      setState((prev) => {
        if (prev.tabs.some((t) => t.runId === runId)) return { ...prev, activeRunId: runId };
        const tabs = [
          ...prev.tabs.filter((t) => t.runId !== evicted),
          emptyTab(runId),
        ];
        return { ...prev, tabs, activeRunId: runId };
      });
      if (evicted != null) cleanupRun(evicted);
      void loadRun(runId, "loadFailed");
    },
    [activateRun, cleanupRun, loadRun],
  );

  const closeRun = useCallback(
    (runId: string) => {
      setState((prev) => {
        const index = prev.tabs.findIndex((t) => t.runId === runId);
        if (index < 0) return prev;
        const tabs = prev.tabs.filter((t) => t.runId !== runId);
        const activeRunId =
          prev.activeRunId === runId
            ? (tabs[index]?.runId ?? tabs[index - 1]?.runId ?? null)
            : prev.activeRunId;
        return { ...prev, tabs, activeRunId };
      });
      cleanupRun(runId);
    },
    [cleanupRun],
  );

  const reseedRun = useCallback(
    (runId: string) => {
      if (!stateRef.current.tabs.some((t) => t.runId === runId)) return;
      reconciledRef.current.delete(runId);
      reseedingRef.current.add(runId);
      // Purge shared cache so server-deleted rows (from rerun) don't replay.
      resetRunStreamCache(runId);
      setState((prev) => ({
        ...prev,
        streamEpochs: { ...prev.streamEpochs, [runId]: (prev.streamEpochs[runId] ?? 0) + 1 },
      }));
      void loadRun(runId, "note");
    },
    [loadRun],
  );

  const addNote = useCallback(
    (
      runId: string,
      note: { kind: StreamNote["kind"]; level: StreamNote["level"]; text: string },
    ) => {
      updateTab(runId, (tab) => withNote(tab, makeNote(note.kind, note.level, note.text)));
    },
    [makeNote, updateTab],
  );

  const handlers = useMemo<RunStreamHandlers>(
    () => ({
      onStepUpdate: (runId, step) => {
        updateTab(runId, (tab) => {
          const index = tab.steps.findIndex((s) => s.id === step.id);
          if (index < 0) return { ...tab, steps: [...tab.steps, step] };
          const merged = mergeStep(tab.steps[index], step);
          const steps = tab.steps.slice();
          steps[index] = merged;
          return { ...tab, steps };
        });
      },
      onRunEvent: (runId, event) => {
        updateTab(runId, (tab) => {
          if (tab.detail == null) return tab;
          if (tab.detail.events.some((e) => e.id === event.id)) return tab;
          return {
            ...tab,
            detail: { ...tab.detail, events: [...tab.detail.events, event] },
          };
        });
      },
      onRunStatus: (runId, status, meta) => {
        updateTab(runId, (tab) => {
          let next = tab;
          if (tab.status !== status) {
            next = withNote(next, makeNote("run", "info", RUN_STATUS_NOTE_TEXT[status]));
          }
          const runError =
            meta.error == null
              ? tab.status === status
                ? tab.runError
                : null
              : tab.runError != null && tab.runError.message === meta.error
                ? { ...tab.runError, sourceNodeId: tab.runError.sourceNodeId ?? meta.errorNodeId }
                : { type: null, message: meta.error, sourceNodeId: meta.errorNodeId };
          return { ...next, status, runError };
        });
        if (isTerminalRunStatus(status)) reconcile(runId);
      },
      onDone: (runId, status) => {
        updateTab(runId, (tab) =>
          tab.status === status
            ? tab
            : withNote({ ...tab, status }, makeNote("run", "info", RUN_STATUS_NOTE_TEXT[status])),
        );
        reconcile(runId);
      },
      onStreamState: (runId, streamState) => {
        updateTab(runId, (tab) => {
          let next = tab;
          const gaveUp =
            !streamState.streaming &&
            streamState.error != null &&
            streamState.error.startsWith(GAVE_UP_SIGNAL);
          if (gaveUp) {
            let lastStreamNote: StreamNote | undefined;
            for (let i = tab.streamNotes.length - 1; i >= 0 && !lastStreamNote; i--) {
              if (tab.streamNotes[i].kind === "stream") lastStreamNote = tab.streamNotes[i];
            }
            if (lastStreamNote?.text !== GAVE_UP_TEXT) {
              next = withNote(next, makeNote("stream", "error", GAVE_UP_TEXT));
            }
          } else if (
            tab.streaming &&
            !streamState.streaming &&
            (tab.status == null || !isTerminalRunStatus(tab.status))
          ) {
            next = withNote(next, makeNote("stream", "warn", RECONNECTING_TEXT));
          }
          if (next.streaming !== streamState.streaming) {
            next = { ...next, streaming: streamState.streaming };
          }
          return next;
        });
      },
    }),
    [makeNote, reconcile, updateTab],
  );

  const activeTab = state.tabs.find((t) => t.runId === state.activeRunId) ?? null;
  // Subscribe only after seed fetch resolved to avoid racing seed vs live updates.
  const shouldStream =
    activeTab != null &&
    activeTab.detail != null &&
    !activeTab.loadFailed &&
    activeTab.status != null &&
    !isTerminalRunStatus(activeTab.status) &&
    (canStreamRun?.(activeTab.detail) ?? true);
  const streamRunId = shouldStream ? activeTab.runId : null;
  const streamEpoch = streamRunId != null ? (state.streamEpochs[streamRunId] ?? 0) : 0;

  useEffect(() => {
    if (streamRunId == null) return;
    const tab = stateRef.current.tabs.find((t) => t.runId === streamRunId);
    const seed = reseedingRef.current.has(streamRunId) ? null : (tab?.detail ?? null);
    const unsubscribe = subscribeRunStream(streamRunId, handlers, { seed });
    return () => {
      unsubscribe();
      updateTab(streamRunId, (t) => (t.streaming ? { ...t, streaming: false } : t));
    };
  }, [streamRunId, streamEpoch, handlers, updateTab]);

  return {
    tabs: state.tabs,
    activeRunId: state.activeRunId,
    activeTab,
    openRun,
    closeRun,
    activateRun,
    reseedRun,
    addNote,
  };
}
