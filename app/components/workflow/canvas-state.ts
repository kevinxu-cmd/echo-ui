/**
 * Workflow canvas graph/selection/camera state — single reducer so undo/redo
 * and reachability can intercept every graph mutation. UI chrome (inspector
 * collapse, test-run timers, etc.) stays as local `useState` in `canvas.tsx`.
 */

import { useCallback, useReducer, useRef } from "react";

import type { CanvasCamera } from "~/components/workflow/canvas-coords";
import type {
  CanvasAgent,
  CanvasFileUpload,
  CanvasGraph,
  CanvasHuman,
  CanvasNodeKind,
  CanvasTrigger,
  WorkflowEdge,
} from "~/components/workflow/canvas-model";
import type { PortSide } from "~/components/workflow/canvas-model";

export const UNDO_STACK_LIMIT = 50;

export type { PortSide };

export type WireFrom =
  | { mode: "downstream"; fromKind: CanvasNodeKind; fromId: string; fromSide: PortSide }
  | { mode: "upstream"; toKind: CanvasNodeKind; toId: string; toSide: PortSide };

export type GraphSnapshot = {
  triggers: CanvasTrigger[];
  agents: CanvasAgent[];
  humans: CanvasHuman[];
  fileUploads: CanvasFileUpload[];
  edges: WorkflowEdge[];
};

export type WorkflowCanvasState = GraphSnapshot & {
  camera: CanvasCamera;
  selectedAgentId: string | null;
  selectedTriggerId: string | null;
  selectedDefinitionId: string | null;
  selectedHumanId: string | null;
  selectedFileUploadId: string | null;
  wireFrom: WireFrom | null;
  wireCursor: { x: number; y: number };
  draggingCanvasNode: { kind: CanvasNodeKind; id: string } | null;
  undoStack: GraphSnapshot[];
  redoStack: GraphSnapshot[];
};

export type SetOpt = { skipHistory?: boolean };

export type WorkflowCanvasAction =
  | { type: "SET_CAMERA"; camera: CanvasCamera }
  | { type: "SET_TRIGGERS"; triggers: CanvasTrigger[]; skipHistory?: boolean }
  | { type: "SET_AGENTS"; agents: CanvasAgent[] | ((prev: CanvasAgent[]) => CanvasAgent[]); skipHistory?: boolean }
  | { type: "SET_HUMANS"; humans: CanvasHuman[]; skipHistory?: boolean }
  | { type: "SET_FILE_UPLOADS"; fileUploads: CanvasFileUpload[]; skipHistory?: boolean }
  | { type: "SET_EDGES"; edges: WorkflowEdge[]; skipHistory?: boolean }
  | { type: "SET_GRAPH"; graph: GraphSnapshot; skipHistory?: boolean }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "PUSH_HISTORY" }
  | { type: "SET_SELECTED_AGENT_ID"; id: string | null }
  | { type: "SET_SELECTED_TRIGGER_ID"; id: string | null }
  | { type: "SET_SELECTED_DEFINITION_ID"; id: string | null }
  | { type: "SET_SELECTED_HUMAN_ID"; id: string | null }
  | { type: "SET_SELECTED_FILE_UPLOAD_ID"; id: string | null }
  | { type: "SET_WIRE_FROM"; wireFrom: WireFrom | null }
  | { type: "SET_WIRE_CURSOR"; cursor: { x: number; y: number } }
  | { type: "SET_DRAGGING_CANVAS_NODE"; node: { kind: CanvasNodeKind; id: string } | null }
  | { type: "RESEED"; graph: GraphSnapshot; camera: CanvasCamera | "keep" | null };

function cloneGraph(g: GraphSnapshot): GraphSnapshot {
  return {
    triggers: g.triggers.map((t) => ({ ...t, definitions: t.definitions.map((d) => ({ ...d })) })),
    agents: g.agents.map((a) => ({
      ...a,
      ...(a.definitions ? { definitions: a.definitions.map((d) => ({ ...d })) } : {}),
      ...(a.enabledToolIds ? { enabledToolIds: [...a.enabledToolIds] } : {}),
      ...(a.variables ? { variables: [...a.variables] } : {}),
      ...(a.requiredInfo ? { requiredInfo: [...a.requiredInfo] } : {}),
    })),
    humans: g.humans.map((h) => ({ ...h })),
    fileUploads: g.fileUploads.map((f) => ({ ...f })),
    edges: g.edges.map((e) => ({ ...e })),
  };
}

function snapshotOf(state: GraphSnapshot): GraphSnapshot {
  return cloneGraph(state);
}

function graphsEqual(a: GraphSnapshot, b: GraphSnapshot): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function pushUndo(state: WorkflowCanvasState): WorkflowCanvasState {
  const snap = snapshotOf(state);
  const undoStack = [...state.undoStack, snap];
  if (undoStack.length > UNDO_STACK_LIMIT) undoStack.shift();
  return { ...state, undoStack, redoStack: [] };
}

function withHistory(
  state: WorkflowCanvasState,
  skipHistory: boolean | undefined,
  next: GraphSnapshot,
): WorkflowCanvasState {
  if (skipHistory) {
    return { ...state, ...next };
  }
  if (graphsEqual(state, next)) {
    return state;
  }
  const withStack = pushUndo(state);
  return { ...withStack, ...next };
}

export function createInitialWorkflowCanvasState(
  initialGraph?: CanvasGraph,
  initialCamera?: CanvasCamera,
): WorkflowCanvasState {
  return {
    triggers: initialGraph?.triggers ?? [],
    agents: initialGraph?.agents ?? [],
    humans: initialGraph?.humans ?? [],
    fileUploads: initialGraph?.fileUploads ?? [],
    edges: initialGraph?.edges ?? [],
    camera: initialCamera ?? { pan: { x: 0, y: 0 }, zoom: 1 },
    selectedAgentId: null,
    selectedTriggerId: null,
    selectedDefinitionId: null,
    selectedHumanId: null,
    selectedFileUploadId: null,
    wireFrom: null,
    wireCursor: { x: 0, y: 0 },
    draggingCanvasNode: null,
    undoStack: [],
    redoStack: [],
  };
}

export function workflowCanvasReducer(
  state: WorkflowCanvasState,
  action: WorkflowCanvasAction,
): WorkflowCanvasState {
  switch (action.type) {
    case "SET_CAMERA":
      return { ...state, camera: action.camera };
    case "SET_SELECTED_AGENT_ID":
      return { ...state, selectedAgentId: action.id };
    case "SET_SELECTED_TRIGGER_ID":
      return { ...state, selectedTriggerId: action.id };
    case "SET_SELECTED_DEFINITION_ID":
      return { ...state, selectedDefinitionId: action.id };
    case "SET_SELECTED_HUMAN_ID":
      return { ...state, selectedHumanId: action.id };
    case "SET_SELECTED_FILE_UPLOAD_ID":
      return { ...state, selectedFileUploadId: action.id };
    case "SET_WIRE_FROM":
      return { ...state, wireFrom: action.wireFrom };
    case "SET_WIRE_CURSOR":
      return { ...state, wireCursor: action.cursor };
    case "SET_DRAGGING_CANVAS_NODE":
      return { ...state, draggingCanvasNode: action.node };
    case "PUSH_HISTORY":
      return pushUndo(state);
    case "SET_TRIGGERS":
      return withHistory(state, action.skipHistory, {
        triggers: action.triggers,
        agents: state.agents,
        humans: state.humans,
        fileUploads: state.fileUploads,
        edges: state.edges,
      });
    case "SET_AGENTS": {
      const agents =
        typeof action.agents === "function" ? action.agents(state.agents) : action.agents;
      return withHistory(state, action.skipHistory, {
        triggers: state.triggers,
        agents,
        humans: state.humans,
        fileUploads: state.fileUploads,
        edges: state.edges,
      });
    }
    case "SET_HUMANS":
      return withHistory(state, action.skipHistory, {
        triggers: state.triggers,
        agents: state.agents,
        humans: action.humans,
        fileUploads: state.fileUploads,
        edges: state.edges,
      });
    case "SET_FILE_UPLOADS":
      return withHistory(state, action.skipHistory, {
        triggers: state.triggers,
        agents: state.agents,
        humans: state.humans,
        fileUploads: action.fileUploads,
        edges: state.edges,
      });
    case "SET_EDGES":
      return withHistory(state, action.skipHistory, {
        triggers: state.triggers,
        agents: state.agents,
        humans: state.humans,
        fileUploads: state.fileUploads,
        edges: action.edges,
      });
    case "SET_GRAPH":
      return withHistory(state, action.skipHistory, action.graph);
    case "UNDO": {
      if (state.undoStack.length === 0) return state;
      const undoStack = [...state.undoStack];
      const prev = undoStack.pop()!;
      const redoStack = [...state.redoStack, snapshotOf(state)];
      return {
        ...state,
        ...prev,
        undoStack,
        redoStack,
      };
    }
    case "REDO": {
      if (state.redoStack.length === 0) return state;
      const redoStack = [...state.redoStack];
      const next = redoStack.pop()!;
      const undoStack = [...state.undoStack, snapshotOf(state)];
      return {
        ...state,
        ...next,
        undoStack,
        redoStack,
      };
    }
    case "RESEED": {
      const camera =
        action.camera === "keep"
          ? state.camera
          : action.camera ?? { pan: { x: 0, y: 0 }, zoom: 1 };
      return createInitialWorkflowCanvasState(action.graph, camera);
    }
    default:
      return state;
  }
}

/**
 * BFS forward from every trigger. Agent/human nodes never reached are
 * unreachable (orphan / disconnected from the trigger DAG).
 */
export function findUnreachableNodes(
  triggers: CanvasTrigger[],
  agents: CanvasAgent[],
  humans: CanvasHuman[],
  fileUploads: CanvasFileUpload[],
  edges: WorkflowEdge[],
): { agentIds: string[]; humanIds: string[]; fileUploadIds: string[] } {
  const reachable = new Set<string>();
  const queue: { kind: CanvasNodeKind; id: string }[] = triggers.map((t) => ({
    kind: "trigger" as const,
    id: t.id,
  }));
  for (const n of queue) reachable.add(`${n.kind}:${n.id}`);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const e of edges) {
      if (e.fromKind !== cur.kind || e.fromId !== cur.id) continue;
      const key = `${e.toKind}:${e.toId}`;
      if (reachable.has(key)) continue;
      reachable.add(key);
      queue.push({ kind: e.toKind, id: e.toId });
    }
  }

  return {
    agentIds: agents.filter((a) => !reachable.has(`agent:${a.id}`)).map((a) => a.id),
    humanIds: humans.filter((h) => !reachable.has(`human:${h.id}`)).map((h) => h.id),
    fileUploadIds: fileUploads.filter((f) => !reachable.has(`file_upload:${f.id}`)).map((f) => f.id),
  };
}

type Updater<T> = T | ((prev: T) => T);

function resolveUpdater<T>(arg: Updater<T>, prev: T): T {
  return typeof arg === "function" ? (arg as (p: T) => T)(prev) : arg;
}

/**
 * Hook used by `<WorkflowCanvas />`. Exposes the same setter shapes as the
 * former `useState` calls so call sites can stay mostly unchanged.
 */
export function useWorkflowCanvasReducer(initialGraph?: CanvasGraph, initialCamera?: CanvasCamera) {
  const [state, dispatch] = useReducer(
    workflowCanvasReducer,
    undefined,
    () => createInitialWorkflowCanvasState(initialGraph, initialCamera),
  );
  const stateRef = useRef(state);
  stateRef.current = state;

  const setCamera = useCallback((arg: Updater<CanvasCamera>) => {
    const camera = resolveUpdater(arg, stateRef.current.camera);
    dispatch({ type: "SET_CAMERA", camera });
  }, []);

  const setTriggers = useCallback((arg: Updater<CanvasTrigger[]>, opt?: SetOpt) => {
    const triggers = resolveUpdater(arg, stateRef.current.triggers);
    dispatch({ type: "SET_TRIGGERS", triggers, skipHistory: opt?.skipHistory });
  }, []);

  const setAgents = useCallback((arg: Updater<CanvasAgent[]>, opt?: SetOpt) => {
    // Pass the updater into the reducer so consecutive patches in one tick
    // (e.g. clear promptOverride + Input onChange) do not clobber each other.
    dispatch({ type: "SET_AGENTS", agents: arg, skipHistory: opt?.skipHistory });
  }, []);

  const setHumans = useCallback((arg: Updater<CanvasHuman[]>, opt?: SetOpt) => {
    const humans = resolveUpdater(arg, stateRef.current.humans);
    dispatch({ type: "SET_HUMANS", humans, skipHistory: opt?.skipHistory });
  }, []);

  const setFileUploads = useCallback((arg: Updater<CanvasFileUpload[]>, opt?: SetOpt) => {
    const fileUploads = resolveUpdater(arg, stateRef.current.fileUploads);
    dispatch({ type: "SET_FILE_UPLOADS", fileUploads, skipHistory: opt?.skipHistory });
  }, []);

  const setEdges = useCallback((arg: Updater<WorkflowEdge[]>, opt?: SetOpt) => {
    const edges = resolveUpdater(arg, stateRef.current.edges);
    dispatch({ type: "SET_EDGES", edges, skipHistory: opt?.skipHistory });
  }, []);

  const setSelectedAgentId = useCallback((arg: Updater<string | null>) => {
    const id = resolveUpdater(arg, stateRef.current.selectedAgentId);
    dispatch({ type: "SET_SELECTED_AGENT_ID", id });
  }, []);
  const setSelectedTriggerId = useCallback((arg: Updater<string | null>) => {
    const id = resolveUpdater(arg, stateRef.current.selectedTriggerId);
    dispatch({ type: "SET_SELECTED_TRIGGER_ID", id });
  }, []);
  const setSelectedDefinitionId = useCallback((arg: Updater<string | null>) => {
    const id = resolveUpdater(arg, stateRef.current.selectedDefinitionId);
    dispatch({ type: "SET_SELECTED_DEFINITION_ID", id });
  }, []);
  const setSelectedHumanId = useCallback((arg: Updater<string | null>) => {
    const id = resolveUpdater(arg, stateRef.current.selectedHumanId);
    dispatch({ type: "SET_SELECTED_HUMAN_ID", id });
  }, []);
  const setSelectedFileUploadId = useCallback((arg: Updater<string | null>) => {
    const id = resolveUpdater(arg, stateRef.current.selectedFileUploadId);
    dispatch({ type: "SET_SELECTED_FILE_UPLOAD_ID", id });
  }, []);
  const setWireFrom = useCallback((arg: Updater<WireFrom | null>) => {
    const wireFrom = resolveUpdater(arg, stateRef.current.wireFrom);
    dispatch({ type: "SET_WIRE_FROM", wireFrom });
  }, []);
  const setWireCursor = useCallback((arg: Updater<{ x: number; y: number }>) => {
    const cursor = resolveUpdater(arg, stateRef.current.wireCursor);
    dispatch({ type: "SET_WIRE_CURSOR", cursor });
  }, []);
  const setDraggingCanvasNode = useCallback(
    (arg: Updater<{ kind: CanvasNodeKind; id: string } | null>) => {
      const node = resolveUpdater(arg, stateRef.current.draggingCanvasNode);
      dispatch({ type: "SET_DRAGGING_CANVAS_NODE", node });
    },
    [],
  );

  const pushHistory = useCallback(() => {
    dispatch({ type: "PUSH_HISTORY" });
  }, []);

  const undo = useCallback(() => {
    dispatch({ type: "UNDO" });
  }, []);

  const redo = useCallback(() => {
    dispatch({ type: "REDO" });
  }, []);

  const setGraph = useCallback((graph: GraphSnapshot, opt?: SetOpt) => {
    dispatch({ type: "SET_GRAPH", graph, skipHistory: opt?.skipHistory });
  }, []);

  const reseed = useCallback((graph: GraphSnapshot, camera: CanvasCamera | "keep" | null) => {
    dispatch({ type: "RESEED", graph, camera });
  }, []);

  return {
    state,
    dispatch,
    // Graph fields
    triggers: state.triggers,
    agents: state.agents,
    humans: state.humans,
    fileUploads: state.fileUploads,
    edges: state.edges,
    camera: state.camera,
    selectedAgentId: state.selectedAgentId,
    selectedTriggerId: state.selectedTriggerId,
    selectedDefinitionId: state.selectedDefinitionId,
    selectedHumanId: state.selectedHumanId,
    selectedFileUploadId: state.selectedFileUploadId,
    wireFrom: state.wireFrom,
    wireCursor: state.wireCursor,
    draggingCanvasNode: state.draggingCanvasNode,
    canUndo: state.undoStack.length > 0,
    canRedo: state.redoStack.length > 0,
    // Setters (useState-compatible)
    setCamera,
    setTriggers,
    setAgents,
    setHumans,
    setFileUploads,
    setEdges,
    setSelectedAgentId,
    setSelectedTriggerId,
    setSelectedDefinitionId,
    setSelectedHumanId,
    setSelectedFileUploadId,
    setWireFrom,
    setWireCursor,
    setDraggingCanvasNode,
    pushHistory,
    undo,
    redo,
    setGraph,
    reseed,
  };
}

export type WorkflowCanvasStore = ReturnType<typeof useWorkflowCanvasReducer>;
