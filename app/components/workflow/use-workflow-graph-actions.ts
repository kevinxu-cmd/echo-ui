/**
 * Inspector-only graph mutation handlers, extracted out of `<WorkflowCanvas />`
 * closures so the route (and the route-rendered node inspectors) can call them
 * directly. Every callback reads through a `storeRef` mirror of the
 * `WorkflowCanvasStore` so identities stay stable across renders while always
 * seeing the latest state — see `canvas-state.ts` for the store itself.
 */
import { useCallback, useMemo, useRef } from "react";

import type {
  CanvasTriggerNodePatch,
  TriggerDefinitionPatch,
  TriggerPickerKind,
  WorkflowLibraryAgentOption,
} from "~/components/workflow/canvas-model";
import { defaultsForTriggerKind } from "~/components/workflow/canvas-model";
import type { WorkflowCanvasStore } from "~/components/workflow/canvas-state";

export type AgentOverridesPatch = {
  promptOverride?: string;
  input?: string;
  outputFormat?: string;
  enabledToolIds?: string[];
  variables?: string[];
  requiredInfo?: string[];
};

export type WorkflowGraphActions = {
  assignAgentFromLibrary: (option: WorkflowLibraryAgentOption) => void;
  clearAgentLibrary: () => void;
  patchAgentOverrides: (
    id: string,
    patch: AgentOverridesPatch,
  ) => void;
  patchAgentEmbeddedDefinition: (definitionId: string, patch: TriggerDefinitionPatch) => void;
  removeAgentEmbeddedDefinition: (definitionId: string) => void;
  patchTriggerNode: (id: string, patch: CanvasTriggerNodePatch) => void;
  patchTriggerDefinition: (triggerId: string, definitionId: string, patch: TriggerDefinitionPatch) => void;
  removeTriggerEntryFromNode: (triggerId: string, definitionId: string) => void;
  addTriggerDefinitionWithKind: (kind: TriggerPickerKind) => void;
  clearNodeSelection: () => void;
};

export function useWorkflowGraphActions(store: WorkflowCanvasStore): WorkflowGraphActions {
  const storeRef = useRef(store);
  storeRef.current = store;

  const assignAgentFromLibrary = useCallback((option: WorkflowLibraryAgentOption) => {
    const id = storeRef.current.selectedAgentId;
    if (id == null) return;
    // Never prefill promptOverride — Input is the authoring surface for the task.
    storeRef.current.setAgents((list) =>
      list.map((a) => {
        if (a.id !== id) return a;
        return {
          ...a,
          assigned: true,
          libraryName: option.label,
          agentId: option.id,
        };
      }),
    );
  }, []);

  const clearAgentLibrary = useCallback(() => {
    const id = storeRef.current.selectedAgentId;
    if (id == null) return;
    storeRef.current.setAgents((list) =>
      list.map((a) =>
        a.id === id
          ? { ...a, assigned: false, libraryName: undefined, agentId: undefined, definitions: undefined }
          : a,
      ),
    );
  }, []);

  /** Node-level agent overrides (Input / Output format / tool toggles) — stored on the graph, never on the agent. */
  const patchAgentOverrides = useCallback(
    (
      id: string,
      patch: AgentOverridesPatch,
    ) => {
      storeRef.current.setAgents((list) => list.map((a) => (a.id === id ? { ...a, ...patch } : a)));
    },
    [],
  );

  const patchTriggerNode = useCallback((id: string, patch: CanvasTriggerNodePatch) => {
    storeRef.current.setTriggers((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }, []);

  const patchTriggerDefinition = useCallback(
    (triggerId: string, definitionId: string, patch: TriggerDefinitionPatch) => {
      storeRef.current.setTriggers((ts) =>
        ts.map((t) => {
          if (t.id !== triggerId) return t;
          return {
            ...t,
            definitions: t.definitions.map((d) => (d.id === definitionId ? { ...d, ...patch } : d)),
          };
        }),
      );
    },
    [],
  );

  /** Removes the selected trigger definition from this canvas node, or clears it if it is the only one. */
  const removeTriggerEntryFromNode = useCallback((triggerId: string, definitionId: string) => {
    const prev = storeRef.current.triggers;
    const t = prev.find((x) => x.id === triggerId);
    if (!t) return;
    if (t.definitions.length > 1) {
      const idx = t.definitions.findIndex((d) => d.id === definitionId);
      const nextDefs = t.definitions.filter((d) => d.id !== definitionId);
      storeRef.current.setTriggers((ts) =>
        ts.map((x) => (x.id === triggerId ? { ...x, definitions: nextDefs } : x)),
      );
      storeRef.current.setSelectedDefinitionId((cur) => {
        if (cur !== definitionId) return cur;
        return nextDefs[Math.max(0, idx - 1)]?.id ?? nextDefs[0].id;
      });
      return;
    }
    storeRef.current.setTriggers((ts) =>
      ts.map((x) =>
        x.id === triggerId
          ? { ...x, configured: false, definitions: [{ id: definitionId }] }
          : x,
      ),
    );
  }, []);

  const patchAgentEmbeddedDefinition = useCallback((definitionId: string, patch: TriggerDefinitionPatch) => {
    const aid = storeRef.current.selectedAgentId;
    if (aid == null) return;
    storeRef.current.setAgents((list) =>
      list.map((a) => {
        if (a.id !== aid) return a;
        const defs = a.definitions ?? [];
        return { ...a, definitions: defs.map((d) => (d.id === definitionId ? { ...d, ...patch } : d)) };
      }),
    );
  }, []);

  const removeAgentEmbeddedDefinition = useCallback((definitionId: string) => {
    const aid = storeRef.current.selectedAgentId;
    if (aid == null) return;
    storeRef.current.setAgents((list) =>
      list.map((a) => {
        if (a.id !== aid) return a;
        const defs = a.definitions ?? [];
        if (defs.length > 1) {
          return { ...a, definitions: defs.filter((d) => d.id !== definitionId) };
        }
        return { ...a, definitions: undefined };
      }),
    );
  }, []);

  /** Appends a new trigger definition on the selected canvas node. */
  const addTriggerDefinitionWithKind = useCallback((kind: TriggerPickerKind) => {
    const nid = storeRef.current.selectedTriggerId;
    if (nid == null) return;
    const newDefId = crypto.randomUUID();
    storeRef.current.setTriggers((ts) =>
      ts.map((t) =>
        t.id === nid
          ? {
              ...t,
              definitions: [
                ...t.definitions,
                {
                  id: newDefId,
                  ...defaultsForTriggerKind(kind),
                },
              ],
            }
          : t,
      ),
    );
    storeRef.current.setSelectedDefinitionId(newDefId);
  }, []);

  const clearNodeSelection = useCallback(() => {
    storeRef.current.setSelectedAgentId(null);
    storeRef.current.setSelectedTriggerId(null);
    storeRef.current.setSelectedDefinitionId(null);
    storeRef.current.setSelectedHumanId(null);
    storeRef.current.setSelectedFileUploadId(null);
  }, []);

  // All 10 callbacks above are useCallback([], ...)-stable, so this object's identity
  // only changes once (never, after mount) — effects that depend on `graphActions`
  // (e.g. canvas.tsx's Escape-key listener) stop re-registering on every render.
  return useMemo(
    () => ({
      assignAgentFromLibrary,
      clearAgentLibrary,
      patchAgentOverrides,
      patchAgentEmbeddedDefinition,
      removeAgentEmbeddedDefinition,
      patchTriggerNode,
      patchTriggerDefinition,
      removeTriggerEntryFromNode,
      addTriggerDefinitionWithKind,
      clearNodeSelection,
    }),
    [
      assignAgentFromLibrary,
      clearAgentLibrary,
      patchAgentOverrides,
      patchAgentEmbeddedDefinition,
      removeAgentEmbeddedDefinition,
      patchTriggerNode,
      patchTriggerDefinition,
      removeTriggerEntryFromNode,
      addTriggerDefinitionWithKind,
      clearNodeSelection,
    ],
  );
}
