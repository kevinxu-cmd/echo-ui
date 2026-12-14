import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { MessageCitationImage, MessageCitationSpan } from "~/types/message";
import { citationImagesFromRaw } from "~/utils/citation-images";
import { citationSpansFromRaw } from "~/utils/citation-spans";
import type { ReasoningEffort } from "~/utils/models";

export type ChatStreamEvent =
  | { type: "meta"; chat_id: string; first_turn: boolean }
  | { type: "delta"; text: string }
  | { type: "reasoning"; text: string }
  | {
      type: "done";
      chat_id: string;
      reply: string;
      model: string;
      title?: string | null;
      echo?: unknown;
      title_job_id?: string | null;
      postprocess_job_id?: string | null;
      citations?: unknown[];
      input_tokens?: number;
      completion_tokens?: number;
      latency_ms?: number;
      context?: {
        used?: number;
        limit?: number | null;
        compacted?: boolean;
      } | null;
    }
  | { type: "error"; message: string; code?: string };

export type ChatStreamInput = {
  message: string;
  chatId?: string;
  agentId?: string;
  enableRag?: boolean;
  includeDocumentIds?: string[];
  excludeDocumentIds?: string[];
  /** Per-chat reranking pass over retrieved Knowledge Base excerpts. */
  reranking?: boolean;
  rerankingType?: "cross_encoder" | "llm";
  reasoningEffort?: ReasoningEffort;
  files?: File[];
  signal?: AbortSignal;
};

export type ChatStreamEcho = {
  state?: string;
  alignment_score?: number;
  round?: number;
};

export type ChatStreamCitation = {
  chunk_id?: string;
  document_id?: string;
  source_type?: "rag" | "attachment" | "sql";
  attachment_id?: string;
  filename?: string;
  excerpt?: string;
  source_url?: string;
  sql?: string;
  sheet?: number;
  highlight_cells?: [number, string][];
  row_span?: { page: number; start: number; end: number };
  images?: MessageCitationImage[];
  spans?: MessageCitationSpan[];
};

export const CHAT_ERROR_CONTEXT_OVERFLOW = "context_overflow";

export type ChatStreamContextUsage = {
  used: number;
  limit: number | null;
  compacted: boolean;
};

export type ChatStreamDone = {
  chatId: string;
  reply: string;
  model: string;
  title?: string | null;
  echo?: ChatStreamEcho;
  context?: ChatStreamContextUsage;
  inputTokens?: number;
  completionTokens?: number;
  latencyMs?: number;
  titleJobId?: string | null;
  postprocessJobId?: string | null;
  citations?: ChatStreamCitation[];
};

function processSseChunk(
  rawEvent: string,
  handlers: {
    onMeta?: (event: Extract<ChatStreamEvent, { type: "meta" }>) => void;
    onDelta?: (text: string) => void;
    onReasoning?: (text: string) => void;
    onDone?: (result: ChatStreamDone) => void;
    onError?: (message: string, code?: string) => void;
  },
  doneResult: { current: ChatStreamDone | null },
): void {
  for (const line of rawEvent.split("\n")) {
    const event = parseSseDataLine(line);
    if (!event) continue;
    if (event.type === "meta") {
      handlers.onMeta?.(event);
    } else if (event.type === "delta") {
      handlers.onDelta?.(event.text);
    } else if (event.type === "reasoning") {
      handlers.onReasoning?.(event.text);
    } else if (event.type === "done") {
      const echo =
        event.echo != null && typeof event.echo === "object"
          ? (event.echo as ChatStreamEcho)
          : undefined;
      const citations: ChatStreamCitation[] | undefined = Array.isArray(event.citations)
        ? (event.citations as Record<string, unknown>[])
            .filter(
              (c) =>
                c.document_id || c.source_type === "attachment" || c.source_type === "sql",
            )
            .map((c) => ({
              chunk_id: c.chunk_id ? String(c.chunk_id) : undefined,
              document_id: c.document_id ? String(c.document_id) : undefined,
              source_type: (c.source_type as "rag" | "attachment" | "sql" | undefined) ?? "rag",
              attachment_id: c.attachment_id ? String(c.attachment_id) : undefined,
              filename: c.filename ? String(c.filename) : undefined,
              excerpt: c.excerpt ? String(c.excerpt) : undefined,
              sql: typeof c.sql === "string" ? c.sql : undefined,
              sheet: typeof c.sheet === "number" ? c.sheet : undefined,
              row_span: rowSpanFromRaw(c.row_span),
              highlight_cells: Array.isArray(c.highlight_cells) ? c.highlight_cells.filter((r): r is [number, string] => Array.isArray(r) && typeof r[0] === "number" && typeof r[1] === "string") : undefined,
              images: citationImagesFromRaw(c.images),
              spans: citationSpansFromRaw(c.spans),
            }))
        : undefined;
      const result: ChatStreamDone = {
        chatId: event.chat_id,
        reply: event.reply,
        model: event.model,
        title: typeof event.title === "string" ? event.title : event.title ?? undefined,
        echo,
        inputTokens: typeof event.input_tokens === "number" ? event.input_tokens : undefined,
        completionTokens: typeof event.completion_tokens === "number" ? event.completion_tokens : undefined,
        latencyMs: typeof event.latency_ms === "number" ? event.latency_ms : undefined,
        titleJobId: typeof event.title_job_id === "string" ? event.title_job_id : undefined,
        postprocessJobId: typeof event.postprocess_job_id === "string" ? event.postprocess_job_id : undefined,
        citations: citations?.length ? citations : undefined,
        context:
          event.context && typeof event.context.used === "number"
            ? {
                used: event.context.used,
                limit:
                  typeof event.context.limit === "number" ? event.context.limit : null,
                compacted: event.context.compacted === true,
              }
            : undefined,
      };
      doneResult.current = result;
      handlers.onDone?.(result);
    } else if (event.type === "error") {
      handlers.onError?.(event.message, event.code);
      throw new ChatStreamError(event.message, event.code ?? null);
    }
  }
}

function parseSseDataLine(line: string): ChatStreamEvent | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("data:")) return null;
  const payload = trimmed.slice(5).trim();
  if (!payload) return null;
  try {
    const parsed = JSON.parse(payload) as ChatStreamEvent;
    if (parsed && typeof parsed === "object" && "type" in parsed) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export class ChatStreamError extends Error {
  constructor(
    message: string,
    readonly code: string | null,
  ) {
    super(message);
    this.name = "ChatStreamError";
  }
}

/** Consume ``POST /api/chat/stream`` and invoke callbacks per SSE event. */
export async function consumeChatStream(
  response: Response,
  handlers: {
    onMeta?: (event: Extract<ChatStreamEvent, { type: "meta" }>) => void;
    onDelta?: (text: string) => void;
    onReasoning?: (text: string) => void;
    onDone?: (result: ChatStreamDone) => void;
    onError?: (message: string, code?: string) => void;
  },
  signal?: AbortSignal,
): Promise<ChatStreamDone> {
  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    let code: string | null = null;
    try {
      const body = (await response.json()) as { error?: string; message?: string; code?: string };
      message = body.error ?? body.message ?? message;
      code = typeof body.code === "string" ? body.code : null;
    } catch (ignored) {
      void ignored;
    }
    handlers.onError?.(message);
    throw new ChatStreamError(message, code);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const message = "Streaming is not supported in this browser.";
    handlers.onError?.(message);
    throw new Error(message);
  }

  const decoder = new TextDecoder();
  let buffer = "";
  const doneHolder = { current: null as ChatStreamDone | null };

  while (true) {
    const { done, value } = await reader.read();
    if (value) {
      buffer += decoder.decode(value, { stream: true });
    }

    let boundary = buffer.indexOf("\n\n");
    while (boundary >= 0) {
      const rawEvent = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      processSseChunk(rawEvent, handlers, doneHolder);
      boundary = buffer.indexOf("\n\n");
    }

    if (done) {
      const tail = buffer.trim();
      if (tail) {
        processSseChunk(tail, handlers, doneHolder);
      }
      break;
    }
  }

  if (!doneHolder.current) {
    if (signal?.aborted) {
      throw new DOMException("The chat stream was stopped.", "AbortError");
    }
    const message = "The assistant stream ended before a completion event.";
    handlers.onError?.(message);
    throw new Error(message);
  }
  return doneHolder.current;
}

export type PostprocessResult = {
  state: string;
  alignmentScore: number;
  round: number;
};

type JobPayload = Record<string, unknown>;

async function waitForJob(jobId: string): Promise<JobPayload | null> {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 30_000);

  try {
    const response = await fetch("/api/job-events", {
      method: "GET",
      headers: { Accept: "text/event-stream" },
      credentials: "same-origin",
      signal: abort.signal,
    });

    if (!response.ok || !response.body) return null;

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
        if (!line.startsWith("data:")) continue;
        const raw = line.slice(5).trim();
        if (!raw) continue;
        try {
          const event = JSON.parse(raw) as {
            job_id: string;
            state: string;
            payload?: JobPayload;
          };
          if (event.job_id !== jobId) continue;
          if (event.state === "SUCCESS" && event.payload) return event.payload;
          if (event.state === "FAILURE" || event.state === "REVOKED") return null;
        } catch (ignored) {
          void ignored;
        }
      }
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
    abort.abort();
  }
}

export async function pollPostprocessJob(
  jobId: string,
): Promise<PostprocessResult | null> {
  const payload = await waitForJob(jobId);
  if (!payload) return null;
  return {
    state: typeof payload.echo_state === "string" ? payload.echo_state : "stable",
    alignmentScore: typeof payload.alignment_score === "number" ? payload.alignment_score : 0,
    round: typeof payload.round === "number" ? payload.round : 0,
  };
}

export const ECHO_SCORING_POLL_MS = 500;
export const ECHO_SCORING_CAP_MS = 20_000;

async function fetchEchoScoringPending(chatId: string): Promise<boolean> {
  const response = await fetch(`/api/chat/scoring?chatId=${encodeURIComponent(chatId)}`, {
    credentials: "same-origin",
  });
  if (!response.ok) return false;
  const body = (await response.json()) as { pending?: unknown };
  return body.pending === true;
}

export async function waitForEchoScoring(
  chatId: string,
  isPending: (chatId: string) => Promise<boolean> = fetchEchoScoringPending,
): Promise<void> {
  const deadline = Date.now() + ECHO_SCORING_CAP_MS;
  while (Date.now() < deadline) {
    const pending = await isPending(chatId).catch(() => false);
    if (!pending) return;
    await new Promise((resolve) => setTimeout(resolve, ECHO_SCORING_POLL_MS));
  }
}

export async function pollTitleJob(jobId: string): Promise<string | null> {
  const payload = await waitForJob(jobId);
  const title = typeof payload?.title === "string" ? payload.title.trim() : "";
  return title || null;
}

// eslint-disable-next-line no-control-regex
const INVALID_JSON_CHARS = /[\uD800-\uDFFF\x00]/g;

function browserTimezone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

export async function postChatStream(input: ChatStreamInput): Promise<Response> {
  const body: Record<string, unknown> = {
    message: input.message.replace(INVALID_JSON_CHARS, "\uFFFD"),
    enable_rag: input.enableRag !== undefined ? input.enableRag : true,
  };
  if (input.chatId) {
    body.chat_id = input.chatId;
  } else if (input.agentId) {
    body.agent_id = input.agentId;
  }
  if (input.chatId && body.enable_rag) {
    body.include_document_ids = null;
    body.exclude_document_ids = null;
  }
  if (input.includeDocumentIds?.length) {
    body.include_document_ids = input.includeDocumentIds;
  }
  if (input.excludeDocumentIds?.length) {
    body.exclude_document_ids = input.excludeDocumentIds;
  }
  if (input.reranking !== undefined) {
    body.reranking = input.reranking;
  }
  if (input.rerankingType) {
    body.reranking_type = input.rerankingType;
  }
  if (input.reasoningEffort !== undefined) {
    body.reasoning_effort = input.reasoningEffort;
  }
  const timezone = browserTimezone();
  if (timezone) {
    body.timezone = timezone;
  }

  if (input.files?.length) {
    const formData = new FormData();
    formData.append("data", JSON.stringify(body));
    for (const file of input.files) {
      formData.append("files", file, file.name);
    }
    return fetch("/api/chat/stream", {
      method: "POST",
      headers: { Accept: "text/event-stream" },
      body: formData,
      signal: input.signal,
    });
  }

  return fetch("/api/chat/stream", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(body),
    signal: input.signal,
  });
}

export function fallbackChatTitle(firstMessage: string): string {
  const snippet = firstMessage.trim().slice(0, 50);
  return snippet || "New chat";
}

export function chatTitleFromMessages(
  messages: { role: "user" | "assistant"; content: string }[],
  fallback: string,
): string {
  const firstUser = messages.find((m) => m.role === "user" && m.content.trim());
  return firstUser ? fallbackChatTitle(firstUser.content) || fallback : fallback;
}

const BOTTOM_THRESHOLD_PX = 48;

export function useStreamStickToBottom(
  scrollRef: RefObject<HTMLElement | null>,
  opts: { isStreaming: boolean; scrollTrigger: unknown; /** Re-bind scroll listener when the scroll node mounts or changes. */ mountTrigger?: unknown },
) {
  const pinned = useRef(true);

  const pinToBottom = useCallback(() => {
    pinned.current = true;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [scrollRef]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sync = () => {
      pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight <= BOTTOM_THRESHOLD_PX;
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    return () => el.removeEventListener("scroll", sync);
  }, [scrollRef, opts.mountTrigger]);

  useLayoutEffect(() => {
    if (opts.isStreaming && pinned.current) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
    }
  }, [opts.isStreaming, opts.scrollTrigger, scrollRef]);

  return { pinToBottom };
}

function rowSpanFromRaw(raw: unknown): { page: number; start: number; end: number } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { page, start, end } = raw as Record<string, unknown>;
  return typeof page === "number" && typeof start === "number" && typeof end === "number"
    ? { page, start, end }
    : undefined;
}
