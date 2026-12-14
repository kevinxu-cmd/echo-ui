import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CHAT_ERROR_CONTEXT_OVERFLOW,
  ChatStreamError,
  consumeChatStream,
  pollTitleJob,
  postChatStream,
  waitForEchoScoring,
} from "./chat-stream";

function sseResponse(events: object[]): Response {
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(new TextEncoder().encode(body), { status: 200 });
}

describe("consumeChatStream", () => {
  it.each([
    [{ type: "error", message: "too long", code: CHAT_ERROR_CONTEXT_OVERFLOW }, CHAT_ERROR_CONTEXT_OVERFLOW],
    [{ type: "error", message: "chat stream failed" }, undefined],
  ])("passes the error code of %j to the handler and throws", async (errorEvent, code) => {
    const seen: { message: string; code?: string }[] = [];

    await expect(
      consumeChatStream(
        sseResponse([
          { type: "meta", chat_id: "c1", first_turn: true },
          { type: "delta", text: "partial" },
          errorEvent,
        ]),
        { onError: (message, c) => seen.push({ message, code: c }) },
      ),
    ).rejects.toBeInstanceOf(ChatStreamError);

    expect(seen).toEqual([{ message: errorEvent.message, code }]);
  });

  it("throws the refusal code of a non-stream error response", async () => {
    const messages: string[] = [];
    const refused = await consumeChatStream(
      Response.json({ error: "tool agents cannot chat", code: "tool_agent_not_chattable" }, { status: 403 }),
      { onError: (m) => messages.push(m) },
    ).catch((e: unknown) => e);

    expect((refused as ChatStreamError).code).toBe("tool_agent_not_chattable");
    expect(messages).toEqual(["tool agents cannot chat"]);

    const broken = await consumeChatStream(Response.json({ error: "Something broke" }, { status: 500 }), {}).catch(
      (e: unknown) => e,
    );
    expect((broken as ChatStreamError).code).toBeNull();
    expect((broken as Error).message).toBe("Something broke");
  });

  it("surfaces a stopped stream as an AbortError, not as a stream failure", async () => {
    const onError = vi.fn();
    const controller = new AbortController();
    controller.abort("stop");

    const stopped = await consumeChatStream(
      sseResponse([
        { type: "meta", chat_id: "c1", first_turn: true },
        { type: "delta", text: "partial" },
      ]),
      { onError },
      controller.signal,
    ).catch((e: unknown) => e);

    expect((stopped as Error).name).toBe("AbortError");
    expect(onError).not.toHaveBeenCalled();
  });

  it("returns context usage and title job id from the done event", async () => {
    const result = await consumeChatStream(
      sseResponse([
        { type: "meta", chat_id: "c1", first_turn: true },
        { type: "delta", text: "hi" },
        {
          type: "done",
          chat_id: "c1",
          reply: "hi",
          model: "gpt-4o",
          context: { used: 1200, limit: 128000, compacted: true },
          title_job_id: "tj1",
        },
      ]),
      {},
    );

    expect(result.context).toEqual({ used: 1200, limit: 128000, compacted: true });
    expect(result.titleJobId).toBe("tj1");
  });

  it("routes reasoning text to onReasoning and keeps it out of the reply", async () => {
    const reasoning: string[] = [];
    const deltas: string[] = [];

    await consumeChatStream(
      sseResponse([
        { type: "meta", chat_id: "c1", first_turn: true },
        { type: "reasoning", text: "17 x 23 " },
        { type: "reasoning", text: "= 391" },
        { type: "delta", text: "No." },
        { type: "done", chat_id: "c1", reply: "No.", model: "gemini/gemini-2.5-flash" },
      ]),
      { onReasoning: (t) => reasoning.push(t), onDelta: (t) => deltas.push(t) },
    );

    expect(reasoning.join("")).toBe("17 x 23 = 391");
    expect(deltas.join("")).toBe("No.");
  });
});

describe("pollTitleJob", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubJobEvents(events: object[]) {
    vi.stubGlobal("fetch", vi.fn(async () => sseResponse(events)));
  }

  it("resolves its own job's generated title, and null on failure", async () => {
    stubJobEvents([
      { job_id: "other", state: "SUCCESS", payload: { title: "Not this one" } },
      { job_id: "tj1", state: "SUCCESS", payload: { chat_id: "c1", title: "  Refund policy  " } },
    ]);
    await expect(pollTitleJob("tj1")).resolves.toBe("Refund policy");

    stubJobEvents([{ job_id: "tj1", state: "FAILURE" }]);
    await expect(pollTitleJob("tj1")).resolves.toBeNull();
  });
});

describe("postChatStream", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("sends the browser's timezone with the message", async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({
      timeZone: "Asia/Taipei",
    } as Intl.ResolvedDateTimeFormatOptions);
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null));
    vi.stubGlobal("fetch", fetchMock);

    await postChatStream({ chatId: "c1", message: "hi" });

    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toMatchObject({ timezone: "Asia/Taipei" });
  });
});

describe("waitForEchoScoring", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves once the score lands, or at the cap while it stays pending", async () => {
    vi.useFakeTimers();
    let settled = false;
    const answers = [true, true, false];
    void waitForEchoScoring("c1", async () => answers.shift() ?? false).then(() => {
      settled = true;
    });
    await vi.advanceTimersByTimeAsync(500);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(settled).toBe(true);

    let capped = false;
    void waitForEchoScoring("c1", async () => true).then(() => {
      capped = true;
    });
    await vi.advanceTimersByTimeAsync(19_000);
    expect(capped).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(capped).toBe(true);
  });
});
