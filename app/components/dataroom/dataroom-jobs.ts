/**
 * Client-side ingest job tracker behind the upload toast and file-card badges.
 *
 * Upload/import/re-ingest flows register an entry when the request starts and
 * attach the Celery job id from the response (`ingest_job_id` on document
 * create and `POST /rag/ingest` — a single task covering parse→chunk→embed).
 * Job status updates arrive via SSE (`/api/job-events`) and are mapped onto
 * the toast's upload / chunking / embedding stages. The snapshot/subscribe
 * surface is unchanged from the original timer-based stand-in.
 */

export type IngestStage = "upload" | "chunking" | "embedding";
export type CrawlStage = "crawl";
export type IngestJobState = "PENDING" | "STARTED" | "SUCCESS" | "FAILURE";

export type IngestEntry = {
  /** Stable client id: the document id when known, else a temp upload id. */
  fileId: string;
  /** Backend document id once the create/import response arrives. */
  documentId?: string;
  fileName: string;
  sizeBytes?: number;
  /** Local upload vs. import from an org storage connector. */
  source: "upload" | "import" | "crawl";
  stages: Record<IngestStage, IngestJobState>;
  /** Celery job id for each stage (upload stage tracks the parse job). */
  jobIds?: Partial<Record<IngestStage, string>>;
  /** One job covers the whole import chain; its success settles every stage. */
  chain?: boolean;
  /** Parse only — no chunk/embed stages (spreadsheets). */
  parseOnly?: boolean;
  /** Crawl progress message from the worker (e.g. "Crawling https://..."). */
  crawlMessage?: string;
  failureMessage?: string;
  crawlMaster?: boolean;
  stopRequested?: boolean;
  singlePage?: boolean;
  aiReadPage?: number;
  /** Last drained progress-event id from the Redis stream. */
  eventCursor?: string;
};

export type IngestSnapshot = { entries: IngestEntry[] };

export const INGEST_STAGES: IngestStage[] = ["upload", "chunking", "embedding"];

export const INGEST_STAGE_LABEL: Record<IngestStage, string> = {
  upload: "dataroom.stageUpload",
  chunking: "dataroom.stageChunking",
  embedding: "dataroom.stageEmbedding",
};

/** Nominal stage durations used for the toast's time estimate. */
export const INGEST_STAGE_MS: Record<IngestStage, number> = {
  upload: 1300,
  chunking: 2100,
  embedding: 2500,
};

const AI_READ_MS = 45_000;

const SIZED_MS_PER_MB = 40_000;
const SIZED_MB_EXPONENT = 0.7;
const SIZED_STAGE_SHARE: Record<IngestStage, number> = {
  upload: 0.6,
  chunking: 0.15,
  embedding: 0.25,
};

function stageEstimateMs(entry: IngestEntry, stage: IngestStage): number {
  if (stage === "upload" && entry.aiReadPage) return AI_READ_MS;
  if (!entry.sizeBytes) return INGEST_STAGE_MS[stage];
  const totalMs = SIZED_MS_PER_MB * (entry.sizeBytes / 1_000_000) ** SIZED_MB_EXPONENT;
  return totalMs * SIZED_STAGE_SHARE[stage];
}

const SSE_RECONNECT_DELAY_MS = 3000;
const SSE_MAX_RECONNECTS = 10;

const EMPTY_SNAPSHOT: IngestSnapshot = { entries: [] };

let entries: IngestEntry[] = [];
let snapshot: IngestSnapshot = EMPTY_SNAPSHOT;
const listeners = new Set<() => void>();
const settledListeners = new Set<(documentId: string) => void>();
const limitHitListeners = new Set<(uncrawledFrontier: number) => void>();
export type FailedUrl = { url: string; error: string };
const failedUrlListeners = new Set<(urls: FailedUrl[]) => void>();
export type ExistingCrawledDoc = {
  url: string;
  document_id: string;
  document_name: string;
  folder_id: string;
  folder_name: string;
};
/** Document ids whose Celery chain finished; cleared once the loader shows them ready. */
const settledDocumentIds = new Set<string>();

function emit() {
  snapshot = { entries };
  for (const listener of listeners) listener();
}

export function subscribeIngest(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Fires once per document when its ingest chain reaches SUCCESS (toast + cards). */
export function subscribeIngestSettled(listener: (documentId: string) => void): () => void {
  settledListeners.add(listener);
  return () => settledListeners.delete(listener);
}

/** Fires when a crawl job reports it hit the weekly page limit; arg = links left uncrawled. */
export function subscribeLimitHit(listener: (uncrawledFrontier: number) => void): () => void {
  limitHitListeners.add(listener);
  return () => limitHitListeners.delete(listener);
}

/** Fires when a crawl job finishes with URLs that couldn't be crawled. */
export function subscribeFailedUrls(listener: (urls: FailedUrl[]) => void): () => void {
  failedUrlListeners.add(listener);
  return () => failedUrlListeners.delete(listener);
}


export function isIngestSettled(documentId: string): boolean {
  return settledDocumentIds.has(documentId);
}

function notifySettled(documentId: string) {
  if (settledDocumentIds.has(documentId)) return;
  settledDocumentIds.add(documentId);
  for (const listener of settledListeners) listener(documentId);
}

function markSettledIfComplete(entry: IngestEntry) {
  if (entryStatus(entry) !== "succeeded") return;
  notifySettled(entry.documentId ?? entry.fileId);
}

export function clearIngestSettled(documentId: string) {
  settledDocumentIds.delete(documentId);
}

export function getIngestSnapshot(): IngestSnapshot {
  return snapshot;
}

export function getServerIngestSnapshot(): IngestSnapshot {
  return EMPTY_SNAPSHOT;
}

function patchEntry(fileId: string, patch: Partial<IngestEntry>) {
  entries = entries.map((entry) =>
    entry.fileId === fileId ? { ...entry, ...patch, stages: patch.stages ?? entry.stages } : entry,
  );
  emit();
}

function applyIngestJobIds(
  entry: IngestEntry,
  jobs: {
    documentId?: string;
    parseJobId?: string | null;
    chunkingJobId?: string | null;
    embeddingJobId?: string | null;
    uploadComplete?: boolean;
    chunkingComplete?: boolean;
    embeddingComplete?: boolean;
  },
): IngestEntry {
  const uploadComplete = jobs.uploadComplete ?? !jobs.parseJobId;
  const chunkingComplete = jobs.chunkingComplete ?? false;
  const embeddingComplete = jobs.embeddingComplete ?? false;

  const jobIds: Partial<Record<IngestStage, string>> = {};
  if (jobs.parseJobId) jobIds.upload = jobs.parseJobId;
  if (jobs.chunkingJobId && !chunkingComplete) jobIds.chunking = jobs.chunkingJobId;
  if (jobs.embeddingJobId && !embeddingComplete) jobIds.embedding = jobs.embeddingJobId;

  const hasTrackableJobs = Boolean(
    jobs.parseJobId ||
      (jobs.chunkingJobId && !chunkingComplete) ||
      (jobs.embeddingJobId && !embeddingComplete),
  );

  const chunkingSkipped = !jobs.chunkingJobId && !chunkingComplete;
  const embeddingSkipped = !jobs.embeddingJobId && !embeddingComplete;
  const parseOnly = chunkingSkipped && embeddingSkipped && Boolean(jobs.parseJobId);

  return {
    ...entry,
    documentId: jobs.documentId ?? entry.documentId,
    chain: false,
    jobIds: hasTrackableJobs ? jobIds : undefined,
    parseOnly,
    stages: {
      upload: jobs.parseJobId ? "STARTED" : uploadComplete ? "SUCCESS" : "PENDING",
      chunking: parseOnly ? "SUCCESS" : chunkingComplete ? "SUCCESS" : "PENDING",
      embedding: parseOnly ? "SUCCESS" : embeddingComplete ? "SUCCESS" : "PENDING",
    },
  };
}

type CrawledDoc = {
  document_id: string;
  document_name: string;
  url: string;
  ingest_stage?: "upload" | "parsing" | "chunking" | "embedding" | "complete";
};

function crawlIngestStages(
  stage?: CrawledDoc["ingest_stage"],
): Record<"upload" | "chunking" | "embedding", IngestJobState> {
  switch (stage) {
    case "complete":
      return { upload: "SUCCESS", chunking: "SUCCESS", embedding: "SUCCESS" };
    case "embedding":
      return { upload: "SUCCESS", chunking: "SUCCESS", embedding: "STARTED" };
    case "chunking":
      return { upload: "SUCCESS", chunking: "STARTED", embedding: "PENDING" };
    case "parsing":
      return { upload: "STARTED", chunking: "PENDING", embedding: "PENDING" };
    default:
      return { upload: "PENDING", chunking: "PENDING", embedding: "PENDING" };
  }
}

type CrawlProgressMeta = {
  stage?: string | null;
  message?: string | null;
  crawling_url?: string | null;
  crawled_docs?: CrawledDoc[] | null;
  limit_hit?: boolean;
  failed_urls?: FailedUrl[] | null;
  already_crawled?: boolean;
  already_crawled_count?: number;
  uncrawled_frontier?: number;
};

const PENDING_STAGES: Record<IngestStage, IngestJobState> = {
  upload: "PENDING",
  chunking: "PENDING",
  embedding: "PENDING",
};

const FAILURE_STAGES: Record<IngestStage, IngestJobState> = {
  upload: "FAILURE",
  chunking: "FAILURE",
  embedding: "FAILURE",
};

function crawlPageRowId(url: string): string {
  return `crawlpage:${url.split("#")[0].replace(/\/+$/, "")}`;
}

function upsertCrawlPage(
  url: string,
  stages: Record<IngestStage, IngestJobState>,
  documentId?: string,
): boolean {
  const rowId = crawlPageRowId(url);
  const existing = entries.find((e) => e.fileId === rowId);
  if (existing) {
    const prev = existing.stages;
    const stagesChanged =
      prev.upload !== stages.upload ||
      prev.chunking !== stages.chunking ||
      prev.embedding !== stages.embedding;
    const docChanged = Boolean(documentId) && existing.documentId !== documentId;
    if (!stagesChanged && !docChanged) return false;
    const next: IngestEntry = { ...existing, stages, documentId: documentId ?? existing.documentId };
    entries = entries.map((e) => (e.fileId === rowId ? next : e));
    if (stages.embedding === "SUCCESS" && next.documentId) markSettledIfComplete(next);
    return true;
  }
  const row: IngestEntry = { fileId: rowId, documentId, fileName: url, source: "crawl", stages };
  entries = [...entries, row];
  if (stages.embedding === "SUCCESS" && documentId) markSettledIfComplete(row);
  return true;
}

function applyCrawlDocs(fileId: string, meta: CrawlProgressMeta): boolean {
  const master = entries.find((e) => e.fileId === fileId);
  if (!master) return false;
  let changed = false;

  if (meta.crawling_url) {
    const newRowId = crawlPageRowId(meta.crawling_url);
    for (const e of entries) {
      if (
        e.source === "crawl" &&
        !e.crawlMaster &&
        e.fileId !== newRowId &&
        !e.documentId &&
        e.stages.upload === "PENDING"
      ) {
        entries = entries.filter((x) => x.fileId !== e.fileId);
        changed = true;
      }
    }
    if (upsertCrawlPage(meta.crawling_url, PENDING_STAGES)) changed = true;
  }
  for (const cd of meta.crawled_docs ?? []) {
    const url = cd.url ?? cd.document_name;
    if (upsertCrawlPage(url, crawlIngestStages(cd.ingest_stage), cd.document_id)) changed = true;
  }
  return changed;
}

function ingestChainStages(
  stage: string | null | undefined,
): Record<IngestStage, IngestJobState> | null {
  switch (stage) {
    case "parsing":
      return { upload: "STARTED", chunking: "PENDING", embedding: "PENDING" };
    case "chunking":
      return { upload: "SUCCESS", chunking: "STARTED", embedding: "PENDING" };
    case "embedding":
      return { upload: "SUCCESS", chunking: "SUCCESS", embedding: "STARTED" };
    default:
      return null;
  }
}

function patchStage(fileId: string, stage: IngestStage, state: IngestJobState) {
  entries = entries.map((entry) =>
    entry.fileId === fileId ? { ...entry, stages: { ...entry.stages, [stage]: state } } : entry,
  );
  emit();
}

/** Register a file whose upload/import HTTP request just started. */
export function startIngest(input: {
  fileId: string;
  fileName: string;
  source: "upload" | "import";
  documentId?: string;
  sizeBytes?: number;
}) {
  const entry: IngestEntry = {
    fileId: input.fileId,
    documentId: input.documentId,
    fileName: input.fileName,
    sizeBytes: input.sizeBytes,
    source: input.source,
    stages: { upload: "STARTED", chunking: "PENDING", embedding: "PENDING" },
  };
  entries = [...entries.filter((e) => e.fileId !== input.fileId), entry];
  emit();
}

/**
 * Re-register in-flight jobs after a reload (the store is in-memory, lost on
 * reload). Handles both web_crawl and ingestion jobs.
 *
 * @param fileNames Optional map of document-id → file name. When provided,
 *   resumed ingest entries show the real name; otherwise a generic label is
 *   used until the next loader refresh.
 */
export async function resumeActiveJobs(
  fileNames?: ReadonlyMap<string, string>,
): Promise<void> {
  if (typeof window === "undefined") return;
  type ListJob = {
    job_id: string;
    operation?: string | null;
    state?: string;
    progress?: (CrawlProgressMeta & { document_id?: string; document_name?: string }) | null;
  };
  let jobs: ListJob[];
  try {
    const res = await fetch("/api/active-jobs");
    if (!res.ok) return;
    const body = (await res.json()) as { jobs?: ListJob[] };
    jobs = body.jobs ?? [];
  } catch {
    return;
  }
  const activeStates = new Set(["PENDING", "STARTED", "PROGRESS", "RETRY"]);
  let added = false;
  for (const job of jobs) {
    if (!activeStates.has(job.state ?? "")) continue;
    if (entries.some((e) => e.jobIds?.upload === job.job_id)) continue;

    if (job.operation === "web_crawl") {
      const resumeId = `crawl-resume-${job.job_id}`;
      if (entries.some((e) => e.fileId === resumeId)) continue;
      const msg = job.progress?.message;
      const url =
        job.progress?.crawled_docs?.[0]?.url ??
        (msg?.startsWith("Crawling ") ? msg.slice("Crawling ".length) : null) ??
        "Web crawl";
      entries = [
        ...entries,
        {
          fileId: resumeId,
          fileName: url,
          source: "crawl",
          chain: true,
          crawlMaster: true,
          singlePage: false,
          jobIds: { upload: job.job_id },
          stages: { upload: "STARTED", chunking: "PENDING", embedding: "PENDING" },
          crawlMessage: msg ?? "Resuming crawl…",
        },
      ];
      added = true;
      continue;
    }

    if (job.operation === "ingestion") {
      const docId = job.progress?.document_id;
      const resumeId = docId ?? `ingest-resume-${job.job_id}`;
      const resolvedName =
        (docId && fileNames?.get(docId)) ??
        job.progress?.document_name ??
        undefined;
      const existing = entries.find((e) => e.fileId === resumeId);
      if (existing) {
        if (resolvedName && existing.fileName !== resolvedName) {
          entries = entries.map((e) =>
            e.fileId === resumeId ? { ...e, fileName: resolvedName } : e,
          );
          added = true;
        }
        continue;
      }
      if (entries.some((e) => e.jobIds?.upload === job.job_id)) continue;
      const stages = ingestChainStages(job.progress?.stage) ?? {
        upload: "STARTED" as const,
        chunking: "PENDING" as const,
        embedding: "PENDING" as const,
      };
      const fileName = resolvedName ?? "Processing…";
      entries = [
        ...entries,
        {
          fileId: resumeId,
          documentId: docId,
          fileName,
          source: "upload",
          chain: true,
          jobIds: { upload: job.job_id },
          stages,
        },
      ];
      added = true;
    }
  }
  if (added) {
    emit();
    ensureConnected();
  }
}

/** Register a crawl job in the toast. Uses chain mode — single job covers all stages. */
export function startCrawl(input: {
  fileId: string;
  url: string;
  jobId: string;
  singlePage?: boolean;
}) {
  const entry: IngestEntry = {
    fileId: input.fileId,
    fileName: input.url,
    source: "crawl",
    chain: true,
    crawlMaster: true,
    singlePage: input.singlePage,
    jobIds: { upload: input.jobId },
    stages: { upload: "STARTED", chunking: "PENDING", embedding: "PENDING" },
    crawlMessage: "Starting crawl…",
  };
  entries = [...entries.filter((e) => e.fileId !== input.fileId), entry];
  emit();
  ensureConnected();
}

/** Reset toast tracking and re-queue processing for an existing document. */
export function restartIngest(input: {
  fileId: string;
  fileName: string;
  source: "upload" | "import";
  documentId?: string;
  aiReadPage?: number;
}) {
  if (input.documentId) clearIngestSettled(input.documentId);
  const matches = (e: IngestEntry) => e.fileId === input.fileId || e.documentId === input.fileId;
  const found = entries.find(matches);
  const prev = input.aiReadPage ? undefined : found;
  const entry: IngestEntry = {
    fileId: input.fileId,
    documentId: input.documentId,
    fileName: input.fileName,
    sizeBytes: found?.sizeBytes,
    source: input.source,
    aiReadPage: input.aiReadPage,
    stages: {
      upload: prev?.stages.upload === "SUCCESS" ? "SUCCESS" : "STARTED",
      chunking: prev?.stages.chunking === "SUCCESS" ? "SUCCESS" : "PENDING",
      embedding: prev?.stages.embedding === "SUCCESS" ? "SUCCESS" : "PENDING",
    },
  };
  entries = [...entries.filter((e) => !matches(e)), entry];
  emit();
}

/** Resume ingest from the last incomplete stage (parse, chunk, or embed). */
export async function reingestDocument(
  documentId: string,
  fileName: string,
  source: "upload" | "import" = "upload",
): Promise<void> {
  restartIngest({ fileId: documentId, fileName, source, documentId });
  const fd = new FormData();
  fd.set("intent", "reingest");
  fd.set("documentId", documentId);
  const response = await fetch("/dataroom", { method: "POST", body: fd });
  const data = (await response.json()) as {
    ok: boolean;
    intent?: string;
    ingestJobId?: string | null;
    uploadComplete?: boolean;
    chunkingComplete?: boolean;
    embeddingComplete?: boolean;
    queued?: boolean;
    error?: string;
  };
  if (!data.ok || data.intent !== "reingest") {
    failIngest(documentId);
    throw new Error(data.error ?? "Failed to restart processing");
  }
  const hasJobs = Boolean(data.ingestJobId);
  const allComplete =
    data.uploadComplete && data.chunkingComplete && data.embeddingComplete && !hasJobs;
  if (!hasJobs && !allComplete) {
    failIngest(documentId);
    throw new Error("Processing queue unavailable");
  }
  attachIngestJobs(documentId, {
    documentId,
    chainJobId: data.ingestJobId,
  });
}

export async function reextractDocument(documentId: string, fileName: string): Promise<void> {
  const response = await fetch(`/api/document-pages/${encodeURIComponent(documentId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reextract: true }),
  });
  const data = (await response.json().catch(() => null)) as {
    ingest_job_id?: string | null;
  } | null;
  if (!response.ok || !data?.ingest_job_id) {
    throw new Error(String(response.status));
  }
  restartIngest({ fileId: documentId, fileName, source: "upload", documentId });
  attachIngestJobs(documentId, { documentId, chainJobId: data.ingest_job_id });
}

export async function rereadPage(
  documentId: string,
  fileName: string,
  page: number,
  mode: "hybrid" | "llm",
): Promise<void> {
  const response = await fetch(`/api/document-pages/${encodeURIComponent(documentId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ page, mode }),
  });
  const data = (await response.json().catch(() => null)) as { job_id?: string | null } | null;
  if (!response.ok || !data?.job_id) {
    throw new Error(String(response.status));
  }
  restartIngest({ fileId: documentId, fileName, source: "upload", documentId, aiReadPage: page });
  attachIngestJobs(documentId, { documentId, chainJobId: data.job_id });
}

/** Re-chunk and re-embed after chunking or embedding RAG settings are saved. */
export async function reingestAfterRagConfigChange(
  documentId: string,
  fileName: string,
): Promise<void> {
  restartIngest({ fileId: documentId, fileName, source: "upload", documentId });
  const response = await fetch(`/api/rag-config/${encodeURIComponent(documentId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ _action: "ingest", redo: true }),
  });
  const data = (await response.json()) as {
    ok: boolean;
    intent?: string;
    ingestJobId?: string | null;
    uploadComplete?: boolean;
    chunkingComplete?: boolean;
    embeddingComplete?: boolean;
    queued?: boolean;
    error?: string;
  };
  if (!data.ok || data.intent !== "ingest") {
    failIngest(documentId);
    throw new Error(data.error ?? "Failed to start re-ingestion");
  }
  const hasJobs = Boolean(data.ingestJobId);
  const allComplete =
    data.uploadComplete && data.chunkingComplete && data.embeddingComplete && !hasJobs;
  if (!hasJobs && !allComplete) {
    failIngest(documentId);
    throw new Error("Processing queue unavailable");
  }
  attachIngestJobs(documentId, {
    documentId,
    chainJobId: data.ingestJobId,
  });
}

/**
 * Wire backend job ids onto an entry once the create/import/ingest response
 * arrives. The HTTP upload itself is done at this point, so the upload stage
 * completes unless a parse job continues it. Stages with no job (e.g. plain
 * text needs no parse) settle immediately; when nothing was queued at all the
 * whole chain is marked done.
 */
export function attachIngestJobs(
  fileId: string,
  jobs: {
    documentId?: string;
    parseJobId?: string | null;
    chunkingJobId?: string | null;
    embeddingJobId?: string | null;
    uploadComplete?: boolean;
    chunkingComplete?: boolean;
    embeddingComplete?: boolean;
    /** Single job covering download + ingest (connector imports). */
    chainJobId?: string | null;
  },
) {
  const entry = entries.find((e) => e.fileId === fileId);
  if (!entry) return;

  if (jobs.chainJobId) {
    patchEntry(fileId, {
      documentId: jobs.documentId ?? entry.documentId,
      jobIds: { upload: jobs.chainJobId },
      chain: true,
      stages: { upload: "STARTED", chunking: "PENDING", embedding: "PENDING" },
    });
    ensureConnected();
    return;
  }

  const next = applyIngestJobIds(entry, jobs);
  const chunkingComplete = jobs.chunkingComplete ?? false;
  const embeddingComplete = jobs.embeddingComplete ?? false;
  const hasTrackableJobs = Boolean(
    jobs.parseJobId ||
      (jobs.chunkingJobId && !chunkingComplete) ||
      (jobs.embeddingJobId && !embeddingComplete),
  );
  if (!hasTrackableJobs) {
    const settled: IngestEntry = {
      ...entry,
      documentId: jobs.documentId ?? entry.documentId,
      chain: false,
      jobIds: undefined,
      stages: { upload: "SUCCESS", chunking: "SUCCESS", embedding: "SUCCESS" },
    };
    patchEntry(fileId, settled);
    markSettledIfComplete(settled);
    return;
  }
  patchEntry(fileId, next);
  ensureConnected();
  markSettledIfComplete(next);
}

/** Mark the in-flight stage failed (e.g. the upload HTTP request errored). */
export function markCrawlStopping(fileId: string) {
  entries = entries.map((e) =>
    e.fileId === fileId ? { ...e, stopRequested: true, crawlMessage: "Stopping…" } : e,
  );
  emit();
}

export function failIngest(fileId: string) {
  const entry = entries.find((e) => e.fileId === fileId);
  if (!entry) return;
  if (entry.source === "crawl" && entry.chain) {
    entries = entries.map((e) =>
      e.fileId === fileId
        ? {
            ...e,
            chain: false,
            jobIds: undefined,
            crawlMessage: "Crawl stopped",
            stages: { upload: "FAILURE", chunking: "FAILURE", embedding: "FAILURE" },
          }
        : e,
    );
    emit();
    return;
  }
  const stage = INGEST_STAGES.find((s) => entry.stages[s] !== "SUCCESS") ?? "upload";
  patchStage(fileId, stage, "FAILURE");
}

/** Remove a single entry from the toast (e.g. a duplicate-skipped file). */
export function removeIngestEntry(fileId: string) {
  const before = entries.length;
  entries = entries.filter((e) => e.fileId !== fileId);
  if (entries.length !== before) emit();
}

/** Drop toast entries only; settled document ids stay until the loader confirms ready. */
export function clearIngest() {
  if (entries.length === 0) return;
  entries = [];
  disconnectSse();
  emit();
}

/* ------------------------------------------------------------------ */
/* SSE event handling                                                    */
/* ------------------------------------------------------------------ */

function mapCeleryState(state: string): IngestJobState {
  if (state === "SUCCESS") return "SUCCESS";
  if (state === "FAILURE" || state === "REVOKED") return "FAILURE";
  if (state === "STARTED" || state === "PROGRESS" || state === "RETRY") return "STARTED";
  return "PENDING";
}

function hasActiveJobs(): boolean {
  return entries.some((e) => entryStatus(e) === "in_progress" && e.jobIds);
}

type JobEvent = {
  job_id: string;
  state: string;
  operation?: string;
  stage?: string;
  document_id?: string;
  error?: string;
  elapsed_seconds?: number;
  progress?: CrawlProgressMeta;
};

function findEntryByJobId(jobId: string): IngestEntry | undefined {
  return entries.find((e) => {
    if (!e.jobIds) return false;
    return Object.values(e.jobIds).includes(jobId);
  });
}

function handleJobEvent(event: JobEvent) {
  const entry = findEntryByJobId(event.job_id);
  if (!entry) return;

  const state = mapCeleryState(event.state);

  if (entry.chain) {
    if (entry.source === "crawl") {
      handleCrawlSseEvent(entry, event, state);
    } else {
      handleIngestChainSseEvent(entry, event, state);
    }
  }

  emit();
  if (!needsSse()) disconnectSse();
}

function handleIngestChainSseEvent(
  entry: IngestEntry,
  event: JobEvent,
  state: IngestJobState,
) {
  if (state === "FAILURE") {
    entries = entries.map((e) =>
      e.fileId === entry.fileId
        ? { ...e, failureMessage: event.error, stages: { ...e.stages, upload: "FAILURE" } }
        : e,
    );
    return;
  }

  if (state === "SUCCESS") {
    const settled: IngestEntry = {
      ...entry,
      chain: false,
      jobIds: undefined,
      stages: { upload: "SUCCESS", chunking: "SUCCESS", embedding: "SUCCESS" },
    };
    entries = entries.map((e) => (e.fileId === entry.fileId ? settled : e));
    markSettledIfComplete(settled);
    return;
  }

  const mapped = ingestChainStages(event.stage ?? event.progress?.stage ?? null);
  if (mapped) {
    const stagesChanged =
      entry.stages.upload !== mapped.upload ||
      entry.stages.chunking !== mapped.chunking ||
      entry.stages.embedding !== mapped.embedding;
    if (stagesChanged) {
      entries = entries.map((e) =>
        e.fileId === entry.fileId ? { ...e, stages: mapped } : e,
      );
    }
  } else if (state === "STARTED" && entry.stages.upload === "PENDING") {
    entries = entries.map((e) =>
      e.fileId === entry.fileId
        ? { ...e, stages: { ...e.stages, upload: "STARTED" } }
        : e,
    );
  }
}

function handleCrawlSseEvent(
  entry: IngestEntry,
  event: JobEvent,
  state: IngestJobState,
) {
  const meta = event.progress;
  const crawlMsg = meta?.message ?? entry.crawlMessage;

  if (meta) {
    applyCrawlDocs(entry.fileId, meta);
  }

  if (state === "FAILURE") {
    if (entry.stages.upload !== "FAILURE") {
      const failMsg = event.error ?? crawlMsg ?? "Crawl failed";
      entries = entries
        .map((e) =>
          e.fileId === entry.fileId
            ? { ...e, chain: false, jobIds: undefined, crawlMessage: failMsg, stages: FAILURE_STAGES }
            : e,
        )
        .filter((e) => !(e.source === "crawl" && !e.crawlMaster && !e.documentId));
    }
    return;
  }

  if (state === "SUCCESS") {
    const limitHit = meta?.limit_hit;
    if (limitHit) {
      const uncrawled = meta?.uncrawled_frontier ?? 0;
      for (const fn of limitHitListeners) fn(uncrawled);
    }
    const failedUrls = meta?.failed_urls;
    if (failedUrls && failedUrls.length > 0) {
      for (const fn of failedUrlListeners) fn(failedUrls);
    }
    const current = entries.find((e) => e.fileId === entry.fileId) ?? entry;
    const finalMessage = current.stopRequested
      ? "Crawl stopped"
      : limitHit
        ? "Stopped - weekly crawl limit reached"
        : (crawlMsg ?? "Crawl complete");
    const settled: IngestEntry = {
      ...current,
      chain: limitHit ? true : false,
      jobIds: undefined,
      crawlMessage: finalMessage,
      stages: limitHit
        ? { upload: "FAILURE", chunking: "FAILURE", embedding: "FAILURE" }
        : { upload: "SUCCESS", chunking: "SUCCESS", embedding: "SUCCESS" },
    };
    entries = entries
      .map((e) => (e.fileId === entry.fileId ? settled : e))
      .filter((e) => !(e.source === "crawl" && !e.crawlMaster && !e.documentId));
    markSettledIfComplete(settled);
    return;
  }

  if (crawlMsg && crawlMsg !== entry.crawlMessage) {
    entries = entries.map((e) =>
      e.fileId === entry.fileId
        ? {
            ...e,
            crawlMessage: crawlMsg,
            stages: entry.singlePage ? e.stages : { ...e.stages, upload: "STARTED" },
          }
        : e,
    );
  } else if (entry.stages.upload === "PENDING") {
    entries = entries.map((e) =>
      e.fileId === entry.fileId
        ? { ...e, stages: { ...e.stages, upload: "STARTED" } }
        : e,
    );
  }
}

/* ------------------------------------------------------------------ */
/* External SSE subscribers                                            */
/* ------------------------------------------------------------------ */

type JobSseCallback = (event: JobEvent) => void;
const externalSubscribers = new Set<JobSseCallback>();

export function subscribeJobSse(cb: JobSseCallback): () => void {
  externalSubscribers.add(cb);
  ensureConnected();
  return () => {
    externalSubscribers.delete(cb);
    if (externalSubscribers.size === 0 && !hasActiveJobs()) disconnectSse();
  };
}

/* ------------------------------------------------------------------ */
/* SSE connection                                                       */
/* ------------------------------------------------------------------ */

let sseAbort: AbortController | null = null;
let sseReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let sseReconnectAttempts = 0;

function connectSse() {
  if (typeof window === "undefined") return;
  if (sseAbort) return;
  sseAbort = new AbortController();
  sseReconnectAttempts = 0;
  void consumeSse(sseAbort);
}

function disconnectSse() {
  if (sseReconnectTimer !== null) {
    clearTimeout(sseReconnectTimer);
    sseReconnectTimer = null;
  }
  if (sseAbort) {
    sseAbort.abort();
    sseAbort = null;
  }
}

async function consumeSse(abort: AbortController) {
  try {
    const response = await fetch("/api/job-events", {
      method: "GET",
      headers: { Accept: "text/event-stream" },
      credentials: "same-origin",
      signal: abort.signal,
    });

    if (!response.ok || !response.body) {
      console.warn("[job-sse] connection failed:", response.status);
      return;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("data:")) {
          const payload = line.slice(5).trim();
          if (!payload) continue;
          try {
            const event = JSON.parse(payload) as JobEvent;
            if (event.job_id) {
              const matched = findEntryByJobId(event.job_id);
              if (!matched && externalSubscribers.size === 0) {
                console.warn("[job-sse] no entry for job", event.job_id);
              }
              handleJobEvent(event);
              for (const cb of externalSubscribers) cb(event);
            }
          } catch {
            console.warn("[job-sse] malformed event:", payload);
          }
        }
      }
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    console.error("[job-sse] error:", error);
  }

  if (sseAbort !== abort) return;
  sseAbort = null;

  if (!needsSse()) return;
  if (sseReconnectAttempts >= SSE_MAX_RECONNECTS) return;

  sseReconnectAttempts += 1;
  sseReconnectTimer = setTimeout(() => {
    sseReconnectTimer = null;
    if (needsSse()) connectSse();
  }, SSE_RECONNECT_DELAY_MS);
}

function needsSse(): boolean {
  return hasActiveJobs() || externalSubscribers.size > 0;
}

function ensureConnected() {
  if (sseAbort || typeof window === "undefined") return;
  if (!needsSse()) return;
  connectSse();
}

/* ------------------------------------------------------------------ */
/* Pure helpers (toast + cards derive everything from the snapshot)    */
/* ------------------------------------------------------------------ */

export function entryStatus(entry: IngestEntry): "in_progress" | "succeeded" | "failed" {
  const states = INGEST_STAGES.map((stage) => entry.stages[stage]);
  if (states.includes("FAILURE")) return "failed";
  if (states.every((state) => state === "SUCCESS")) return "succeeded";
  return "in_progress";
}

/** Live ingestion state for a file/document id, or null when untracked. */
export function fileIngestStatus(
  snap: IngestSnapshot,
  fileId: string,
): "in_progress" | "succeeded" | "failed" | null {
  const entry = snap.entries.find((e) => e.fileId === fileId || e.documentId === fileId);
  if (entry) return entryStatus(entry);
  if (isIngestSettled(fileId)) return "succeeded";
  return null;
}

export type IngestSummary = {
  totalFiles: number;
  doneFiles: number;
  failedFiles: number;
  /** 0–1 across every stage of every tracked file. */
  progress: number;
  remainingMs: number;
  allSettled: boolean;
};

export function summarizeIngest(list: IngestEntry[]): IngestSummary {
  const isMasterCrawl = (e: IngestEntry) => e.crawlMaster === true;
  const crawlActive = list.some((e) => isMasterCrawl(e) && entryStatus(e) === "in_progress");
  let done = 0;
  let failed = 0;
  let units = 0;
  let remainingMs = 0;
  let counted = 0;
  for (const entry of list) {
    if (isMasterCrawl(entry)) continue;
    counted += 1;
    const status = entryStatus(entry);
    if (status === "succeeded") done += 1;
    if (status === "failed") failed += 1;
    const stages = entry.parseOnly ? (["upload"] as const) : INGEST_STAGES;
    if (status === "failed") {
      units += stages.length;
      continue;
    }
    for (const stage of stages) {
      const state = entry.stages[stage];
      const ms = stageEstimateMs(entry, stage);
      if (state === "SUCCESS") units += 1;
      else if (state === "STARTED") {
        units += 0.5;
        remainingMs += ms / 2;
      } else {
        remainingMs += ms;
      }
    }
  }
  const totalUnits = list.reduce(
    (sum, e) => sum + (e.crawlMaster ? 0 : e.parseOnly ? 1 : INGEST_STAGES.length),
    0,
  );
  return {
    totalFiles: counted,
    doneFiles: done,
    failedFiles: failed,
    progress: totalUnits === 0 ? 0 : units / totalUnits,
    remainingMs,
    allSettled:
      !crawlActive &&
      (counted > 0 ? done + failed === counted : list.some(isMasterCrawl)),
  };
}

export function formatIngestEstimate(remainingMs: number, t?: (key: string, fallback: string, opts?: Record<string, unknown>) => string): string {
  const seconds = Math.max(1, Math.ceil(remainingMs / 1000));
  if (t) {
    if (seconds < 60) return t("dataroom.secondsLeft", "~{{count}}s left", { count: seconds });
    return t("dataroom.minutesLeft", "~{{count}}m left", { count: Math.ceil(seconds / 60) });
  }
  if (seconds < 60) return `~${seconds}s left`;
  return `~${Math.ceil(seconds / 60)}m left`;
}
