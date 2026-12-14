/**
 * Dataroom upload/processing status, rendered as a sticky entry in the app's
 * toast stack (`~/components/ui/organisms/toaster`).
 *
 * It reads the shared ingest job store and stays until every job is fully done:
 * collapsed it shows counts plus a time estimate, expanded it lists upload /
 * chunking / embedding per file (Import for connector imports). Expanded by
 * default while jobs are tracked.
 *
 * `DataroomIngestToast` is headless. It is mounted in `root.tsx` so long-running
 * ingests survive navigation, and it pushes its body through `toast.custom` so
 * this surface shares one stack with every other toast rather than competing
 * for the same bottom-right corner.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Loader2,
  RotateCcw,
  Square,
  X,
} from "lucide-react";

import { toast } from "~/components/ui/organisms/toaster";
import {
  clearIngest,
  entryStatus,
  failIngest,
  formatIngestEstimate,
  getIngestSnapshot,
  getServerIngestSnapshot,
  INGEST_STAGE_LABEL,
  INGEST_STAGES,
  markCrawlStopping,
  reingestDocument,
  resumeActiveJobs,
  subscribeIngest,
  summarizeIngest,
  type IngestEntry,
  type IngestJobState,
  type IngestSnapshot,
} from "~/components/dataroom/dataroom-jobs";
import { Tooltip } from "~/components/ui/molecules/tooltip";

/** Stable id, so every snapshot updates the one toast in place. */
const INGEST_TOAST_ID = "dataroom-ingest";

function StageIndicator({ state, label }: { state: IngestJobState; label: string }) {
  return (
    <span
      className={`flex items-center gap-1 text-[11px] leading-4 ${
        state === "FAILURE"
          ? "text-[var(--accent-red)]"
          : state === "SUCCESS"
            ? "text-[var(--text-secondary)]"
            : state === "STARTED"
              ? "text-[var(--accent-blue)]"
              : "text-[var(--text-muted)]"
      }`}
    >
      {state === "SUCCESS" ? (
        <Check className="size-3 shrink-0" strokeWidth={2.5} aria-hidden />
      ) : state === "FAILURE" ? (
        <X className="size-3 shrink-0" strokeWidth={2.5} aria-hidden />
      ) : state === "STARTED" ? (
        <Loader2 className="size-3 shrink-0 animate-spin" strokeWidth={2.5} aria-hidden />
      ) : (
        <span className="mx-[5px] size-[5px] shrink-0 rounded-full bg-current" aria-hidden />
      )}
      {label}
    </span>
  );
}

function StopButton({ entry }: { entry: IngestEntry }) {
  const { t } = useTranslation("common");
  const [stopping, setStopping] = useState(false);
  return (
    <button
      type="button"
      disabled={stopping}
      className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-[4px] px-1 py-0 text-[11px] font-medium leading-4 text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--accent-red)] focus:outline-none disabled:cursor-default disabled:opacity-50"
      onClick={() => {
        setStopping(true);
        void revokeEntry(entry).finally(() => setStopping(false));
      }}
    >
      <Square className="size-2.5" strokeWidth={2.5} fill="currentColor" aria-hidden />
      {stopping ? "…" : t("dataroom.stop", "Stop")}
    </button>
  );
}

function EntryRow({ entry }: { entry: IngestEntry }) {
  const { t } = useTranslation("common");
  const status = entryStatus(entry);
  const isMasterCrawl = entry.crawlMaster === true;
  const isCrawlPage = entry.source === "crawl" && !entry.chain;
  const documentId = entry.documentId ?? (entry.fileId.startsWith("upload-") ? null : entry.fileId);
  const canRestart = status === "failed" && Boolean(documentId) && !isMasterCrawl;
  const canStop = status === "in_progress" && Boolean(entry.jobIds);

  return (
    <li className="flex flex-col gap-0.5 rounded-[8px] px-2 py-1.5 transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)]">
      <span className="flex items-center gap-1.5">
        <Tooltip label={entry.fileName}>
          <span
            className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]"
          >
            {isMasterCrawl || isCrawlPage ? `🌐 ${entry.fileName}` : entry.fileName}
          </span>
        </Tooltip>
        {canRestart ? (
          <button
            type="button"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium leading-4 text-[var(--accent-orange)] transition-colors duration-fast ease-out hover:bg-[var(--accent-orange-tint)] focus:outline-none"
            onClick={() => {
              if (!documentId) return;
              void reingestDocument(documentId, entry.fileName, "upload").catch(() => {});
            }}
          >
            <RotateCcw className="size-3" strokeWidth={2} aria-hidden />
            {t("dataroom.restart", "Restart")}
          </button>
        ) : null}
        {status === "failed" && !canRestart ? (
          <span className="shrink-0 text-[11px] font-medium leading-4 text-[var(--accent-red)]">
            {isMasterCrawl ? t("dataroom.stopped", "Stopped") : t("dataroom.failed", "Failed")}
          </span>
        ) : null}
      </span>
      {isMasterCrawl ? (
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[11px] leading-4 text-[var(--text-muted)]">
            {entry.crawlMessage ?? t("dataroom.crawling", "Crawling…")}
          </span>
          {canStop ? <StopButton entry={entry} /> : null}
        </span>
      ) : (
        <span className="flex items-center gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            {isCrawlPage && (
              <StageIndicator state={entry.documentId ? "SUCCESS" : "STARTED"} label={t("dataroom.stageCrawl")} />
            )}
            {(entry.parseOnly ? (["upload"] as const) : INGEST_STAGES).map((stage) => (
              <StageIndicator
                key={stage}
                state={entry.stages[stage]}
                label={
                  stage === "upload" && entry.aiReadPage
                    ? t("dataroom.stageAiRead", "AI reading page {{page}}", { page: entry.aiReadPage })
                    : stage === "upload" && entry.source === "import"
                    ? t("dataroom.import", "Import")
                    : stage === "upload" && entry.parseOnly
                      ? t("dataroom.processing", "Processing")
                      : t(INGEST_STAGE_LABEL[stage])
                }
              />
            ))}
          </span>
          {canStop ? <StopButton entry={entry} /> : null}
        </span>
      )}
      {status === "failed" && entry.failureMessage ? (
        <span className="text-[11px] leading-4 text-[var(--accent-red)]">{entry.failureMessage}</span>
      ) : null}
    </li>
  );
}

async function revokeEntry(entry: IngestEntry) {
  if (!entry.jobIds) return;
  if (entry.crawlMaster) markCrawlStopping(entry.fileId);
  const promises: Promise<void>[] = [];
  for (const jobId of Object.values(entry.jobIds)) {
    if (!jobId) continue;
    promises.push(
      (async () => {
        try {
          const fd = new FormData();
          fd.set("intent", "revoke");
          await fetch(`/api/jobs/${encodeURIComponent(jobId)}`, {
            method: "POST",
            body: fd,
          });
        } catch {
          // best effort
        }
      })(),
    );
  }
  await Promise.allSettled(promises);
  if (!entry.crawlMaster) {
    failIngest(entry.fileId);
  } else {
    setTimeout(() => {
      const current = getIngestSnapshot().entries.find((e) => e.fileId === entry.fileId);
      if (current && current.jobIds) failIngest(entry.fileId);
    }, 15_000);
  }
}

/**
 * The body of the dataroom's upload and processing toast: a headline such as
 * "Processed 2 of 5 files", with a failure count and a time estimate, that
 * expands to list each file, over a thin progress line. Once every file has
 * settled, it can be dismissed. The toast stack supplies the surface, the
 * border, and the motion.
 */
export function IngestToastBody({
  snapshot,
  expanded,
  onToggleExpanded,
}: {
  snapshot: IngestSnapshot;
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const { t } = useTranslation("common");
  const masterEntries = snapshot.entries.filter((e) => e.crawlMaster);
  const pageEntries = snapshot.entries.filter((e) => !e.crawlMaster);
  const summary = summarizeIngest(snapshot.entries);
  const settledCount = summary.doneFiles + summary.failedFiles;

  const fileWord = summary.totalFiles === 1 ? t("dataroom.file", "file") : t("dataroom.files", "files");
  const aiReadsOnly = pageEntries.length > 0 && pageEntries.every((e) => e.aiReadPage);
  const headline = aiReadsOnly
    ? summary.allSettled
      ? summary.failedFiles > 0
        ? t("dataroom.aiReadFailed", "AI couldn't finish reading the page")
        : t("dataroom.aiReadDone", "Text improved with AI")
      : t("dataroom.aiReading", "Improving text with AI")
    : summary.allSettled
    ? t("dataroom.filesProcessed", "{{done}} of {{total}} {{fileWord}} processed", { done: summary.doneFiles, total: summary.totalFiles, fileWord })
    : t("dataroom.processingFiles", "Processed {{settled}} of {{total}} {{fileWord}}", { settled: settledCount, total: summary.totalFiles, fileWord });

  return (
    <div className="relative" aria-label="Upload and processing status">
      <div className="flex items-center gap-1 py-1.5 pl-1.5 pr-1.5">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? "Collapse processing details" : "Expand processing details"}
          onClick={onToggleExpanded}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-[8px] px-1.5 py-1 text-left transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] focus:outline-none"
        >
          {summary.allSettled ? (
            summary.failedFiles > 0 ? (
              <AlertTriangle className="size-4 shrink-0 text-[var(--accent-red)]" strokeWidth={2} aria-hidden />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-[var(--accent-green)]" strokeWidth={2} aria-hidden />
            )
          ) : (
            <Loader2 className="size-4 shrink-0 animate-spin text-[var(--accent-blue)]" strokeWidth={2} aria-hidden />
          )}
          <span className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]">
            {headline}
            {summary.failedFiles > 0 && (
              <span className="text-[var(--accent-red)]">
                {" "}· {t("dataroom.countFailed", "{{count}} failed", { count: summary.failedFiles })}
              </span>
            )}
            {!summary.allSettled && (
              <span className="text-[var(--text-muted)]">
                {" "}· {formatIngestEstimate(summary.remainingMs, t)}
              </span>
            )}
          </span>
          <ChevronDown
            className={`size-4 shrink-0 text-[var(--text-secondary)] transition-transform duration-base ease-out ${expanded ? "rotate-180" : ""}`}
            strokeWidth={2}
            aria-hidden
          />
        </button>
        {summary.allSettled && (
          <button
            type="button"
            aria-label="Dismiss processing status"
            onClick={clearIngest}
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus:outline-none"
          >
            <X className="size-4" strokeWidth={2} aria-hidden />
          </button>
        )}
      </div>

      {masterEntries.length > 0 ? (
        <ul className="border-t border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-1">
          {masterEntries.map((entry) => (
            <EntryRow key={entry.fileId} entry={entry} />
          ))}
        </ul>
      ) : null}

      {expanded && pageEntries.length > 0 ? (
        <ul className="um-reveal max-h-[240px] overflow-y-auto border-t border-solid border-[var(--border-subtle)] p-1 pb-2">
          {pageEntries.map((entry) => (
            <EntryRow key={entry.fileId} entry={entry} />
          ))}
        </ul>
      ) : null}

      {/* Thin progress line across the very bottom edge */}
      <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[var(--bg-tertiary)]" aria-hidden>
        <div
          className="h-full bg-[var(--accent-blue)] transition-[width] duration-base ease-out"
          style={{ width: `${Math.round(summary.progress * 100)}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Headless driver: mirrors the ingest store into a single sticky toast.
 *
 * The expand state lives here rather than in the body, because the body is
 * rebuilt on every snapshot and would otherwise collapse on each job update.
 */
export function DataroomIngestToast() {
  const snapshot = useSyncExternalStore(
    subscribeIngest,
    getIngestSnapshot,
    getServerIngestSnapshot,
  );
  const [expanded, setExpanded] = useState(true);
  const prevEntryCount = useRef(0);

  useEffect(() => {
    void resumeActiveJobs();
  }, []);

  useEffect(() => {
    if (snapshot.entries.length > prevEntryCount.current) setExpanded(true);
    prevEntryCount.current = snapshot.entries.length;
  }, [snapshot.entries.length]);

  useEffect(() => {
    if (snapshot.entries.length === 0) {
      toast.dismiss(INGEST_TOAST_ID);
      return;
    }
    toast.custom(
      <IngestToastBody
        snapshot={snapshot}
        expanded={expanded}
        onToggleExpanded={() => setExpanded((value) => !value)}
      />,
      {
        id: INGEST_TOAST_ID,
        // Progress is not a notification; it leaves when the work does, and it
        // is cleared through its own control rather than swiped away.
        duration: null,
        dismissible: false,
      },
    );
  }, [snapshot, expanded]);

  return null;
}
