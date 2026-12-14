import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight, FileText, Folder, Loader2, Cloud } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { cn } from "~/utils/cn";

export type ConnectorConnection = {
  id: string;
  provider: string;
  displayName: string;
  canSave?: boolean;
};

export type BrowseEntry = {
  fileId: string;
  name: string;
  path: string;
  mimeType: string;
  sizeBytes: number;
  isFolder: boolean;
};

export function ConnectorFilePicker({
  connections,
  onBrowse,
  onSelectFile,
  onSelectFolder,
  onClose,
}: {
  connections: ConnectorConnection[];
  onBrowse: (connectionId: string, path: string) => Promise<BrowseEntry[]>;
  onSelectFile?: (connectionId: string, fileId: string, fileName: string, mimeType: string) => Promise<void>;
  onSelectFolder?: (connectionId: string, path: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const [selectedConnection, setSelectedConnection] = useState<ConnectorConnection | null>(null);
  const [entries, setEntries] = useState<BrowseEntry[]>([]);
  const [pathStack, setPathStack] = useState<string[]>([""]);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const browse = useCallback(
    async (connectionId: string, path: string) => {
      setLoading(true);
      setError(null);
      try {
        const result = await onBrowse(connectionId, path);
        setEntries(result);
      } catch {
        setError(t("workflow.run.browseFailed", "Failed to browse connection."));
        setEntries([]);
      } finally {
        setLoading(false);
      }
    },
    [onBrowse, t],
  );

  const handleSelectConnection = useCallback(
    (conn: ConnectorConnection) => {
      setSelectedConnection(conn);
      setPathStack([""]);
      void browse(conn.id, "");
    },
    [browse],
  );

  const handleOpenFolder = useCallback(
    (entry: BrowseEntry) => {
      if (!selectedConnection) return;
      setPathStack((prev) => [...prev, entry.path]);
      void browse(selectedConnection.id, entry.path);
    },
    [selectedConnection, browse],
  );

  const handleBack = useCallback(() => {
    if (!selectedConnection || pathStack.length <= 1) {
      setSelectedConnection(null);
      setEntries([]);
      setPathStack([""]);
      return;
    }
    const newStack = pathStack.slice(0, -1);
    setPathStack(newStack);
    void browse(selectedConnection.id, newStack[newStack.length - 1]);
  }, [selectedConnection, pathStack, browse]);

  const handleSelectFile = useCallback(
    async (entry: BrowseEntry) => {
      if (!selectedConnection || !onSelectFile) return;
      setDownloading(entry.fileId);
      setError(null);
      try {
        await onSelectFile(selectedConnection.id, entry.fileId, entry.name, entry.mimeType);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : t("workflow.run.fileDownloadFailed", "Failed to download file."));
      } finally {
        setDownloading(null);
      }
    },
    [selectedConnection, onSelectFile, onClose, t],
  );

  const currentPath = pathStack[pathStack.length - 1] ?? "";
  const handleSelectFolder = useCallback(async () => {
    if (!selectedConnection || !onSelectFolder) return;
    setDownloading(currentPath);
    setError(null);
    try {
      await onSelectFolder(selectedConnection.id, currentPath);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("workflow.run.fileSaveFailed", "Failed to save file."));
    } finally {
      setDownloading(null);
    }
  }, [selectedConnection, onSelectFolder, onClose, currentPath, t]);

  const formatSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {selectedConnection ? (
            <button
              type="button"
              onClick={handleBack}
              aria-label={t("common.back", "Back")}
              className="flex size-6 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <ChevronLeft className="size-4" strokeWidth={2} aria-hidden />
            </button>
          ) : null}
          <p className="text-[13px] font-semibold text-[var(--text-primary)]">
            {selectedConnection ? selectedConnection.displayName : t("workflow.chooseConnection", "Choose a connection")}
          </p>
        </div>
        <Button size="sm" variant="link" onClick={onClose}>
          {t("workflow.cancel", "Cancel")}
        </Button>
      </div>

      {error ? (
        <p className="text-small font-medium text-[var(--accent-red)]">{error}</p>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="size-5 animate-spin text-[var(--text-muted)]" strokeWidth={2} />
        </div>
      ) : !selectedConnection ? (
        <div className="flex flex-col gap-1">
          {connections.map((conn) => (
            <button
              key={conn.id}
              type="button"
              onClick={() => handleSelectConnection(conn)}
              className="flex items-center gap-3 rounded-[8px] px-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <Cloud className="size-4 shrink-0 text-[var(--accent-blue)]" strokeWidth={2} aria-hidden />
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                  {conn.displayName}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">{conn.provider}</p>
              </div>
              <ChevronRight className="ml-auto size-4 shrink-0 text-[var(--text-disabled)]" strokeWidth={2} aria-hidden />
            </button>
          ))}
          {connections.length === 0 ? (
            <p className="py-4 text-center text-small text-[var(--text-muted)]">
              {t("workflow.noStorageConnections", "No storage connections available.")}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="flex max-h-[320px] flex-col gap-0.5 overflow-y-auto">
          {entries
            .sort((a, b) => (a.isFolder === b.isFolder ? a.name.localeCompare(b.name) : a.isFolder ? -1 : 1))
            .map((entry) => (
              <button
                key={entry.fileId}
                type="button"
                disabled={downloading != null || (onSelectFolder != null && !entry.isFolder)}
                onClick={() => (entry.isFolder ? handleOpenFolder(entry) : handleSelectFile(entry))}
                className={cn(
                  "flex items-center gap-2.5 rounded-[8px] px-3 py-2 text-left transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                  downloading === entry.fileId && "opacity-60",
                )}
              >
                {entry.isFolder ? (
                  <Folder className="size-4 shrink-0 text-[var(--accent-blue)]" strokeWidth={2} aria-hidden />
                ) : (
                  <FileText className="size-4 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
                )}
                <span className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]">
                  {entry.name}
                </span>
                {entry.isFolder ? (
                  <ChevronRight className="size-3.5 shrink-0 text-[var(--text-disabled)]" strokeWidth={2} aria-hidden />
                ) : (
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
                    {downloading === entry.fileId ? (
                      <Loader2 className="inline size-3 animate-spin" strokeWidth={2} />
                    ) : (
                      formatSize(entry.sizeBytes)
                    )}
                  </span>
                )}
              </button>
            ))}
          {entries.length === 0 ? (
            <p className="py-4 text-center text-small text-[var(--text-muted)]">
              {t("workflow.folderEmpty", "This folder is empty.")}
            </p>
          ) : null}
        </div>
      )}
      {onSelectFolder != null && selectedConnection != null && !loading ? (
        <Button size="sm" variant="primary" onClick={handleSelectFolder} disabled={downloading != null}>
          {downloading != null ? t("workflow.run.saving", "Saving…") : t("workflow.run.saveHere", "Save here")}
        </Button>
      ) : null}
    </div>
  );
}
