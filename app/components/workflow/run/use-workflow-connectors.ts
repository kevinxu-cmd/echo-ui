import { useCallback, useMemo, useRef, useState } from "react";

import type { BrowseEntry, ConnectorConnection } from "~/components/workflow/run/connector-file-picker";
import type { WorkflowFileRunInput } from "~/lib/workflow-file-run-input";
import { tr } from "~/lib/tr";

export type WorkflowConnectors = {
  connections: ConnectorConnection[];
  loadFailed: boolean;
  load: () => void;
  browse: (connectionId: string, path: string) => Promise<BrowseEntry[]>;
  downloadFile: (connectionId: string, fileId: string, fileName: string) => Promise<WorkflowFileRunInput>;
};

const NO_CONNECTIONS: ConnectorConnection[] = [];

async function postConnectorAction<T>(fields: Record<string, string>): Promise<T> {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) fd.set(key, value);
  const response = await fetch("/api/workflow-connectors", { method: "POST", body: fd });
  const data = (await response.json()) as { ok: boolean; error?: string; errorKey?: string } & T;
  if (!data.ok) {
    const fallback = data.error ?? tr("workflow.run.connectorRequestFailed", "Connected storage request failed.");
    throw new Error(data.errorKey ? tr(data.errorKey, fallback) : fallback);
  }
  return data;
}

export function useWorkflowConnectors(preloaded?: ConnectorConnection[]): WorkflowConnectors {
  const [fetched, setFetched] = useState<ConnectorConnection[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const requestedRef = useRef(false);

  const load = useCallback(() => {
    if (preloaded != null || requestedRef.current) return;
    requestedRef.current = true;
    setLoadFailed(false);
    fetch("/api/workflow-connectors")
      .then(async (response) => {
        if (!response.ok) throw new Error(response.statusText);
        return (await response.json()) as { connections?: ConnectorConnection[] };
      })
      .then((data) => setFetched(data.connections ?? NO_CONNECTIONS))
      .catch(() => {
        requestedRef.current = false;
        setLoadFailed(true);
      });
  }, [preloaded]);

  const browse = useCallback(async (connectionId: string, path: string) => {
    const data = await postConnectorAction<{ entries: BrowseEntry[] }>({ intent: "browseConnection", connectionId, path });
    return data.entries;
  }, []);

  const downloadFile = useCallback(async (connectionId: string, fileId: string, fileName: string) => {
    const data = await postConnectorAction<{ file: WorkflowFileRunInput }>({
      intent: "downloadConnectionFile",
      connectionId,
      fileId,
    });
    return { ...data.file, filename: data.file.filename || fileName };
  }, []);

  const connections = preloaded ?? fetched ?? NO_CONNECTIONS;
  return useMemo(
    () => ({ connections, loadFailed, load, browse, downloadFile }),
    [connections, loadFailed, load, browse, downloadFile],
  );
}
