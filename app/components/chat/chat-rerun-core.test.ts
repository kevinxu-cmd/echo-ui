import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  RERUN_STORAGE_KEY,
  collectRerunPrompts,
  consumeRerun,
  countConversationPrompts,
  orderAgentsByRecency,
  stashRerun,
  type RerunPayload,
} from "./chat-rerun-core";

const AGENTS = [
  { id: "legal", name: "Legal" },
  { id: "finance", name: "Finance" },
  { id: "marketing", name: "Marketing" },
  { id: "hr", name: "HR" },
];

describe("orderAgentsByRecency", () => {
  it.each([
    ["recent first, rest A-Z", [{ agentId: "marketing", updatedAt: 100 }, { agentId: "finance", updatedAt: 300 }], ["finance", "marketing", "hr", "legal"]],
    ["latest chat per agent", [{ agentId: "legal", updatedAt: 50 }, { agentId: "finance", updatedAt: 200 }, { agentId: "legal", updatedAt: 400 }], ["legal", "finance", "hr", "marketing"]],
    ["ties broken A-Z", [{ agentId: "marketing", updatedAt: 100 }, { agentId: "finance", updatedAt: 100 }], ["finance", "marketing", "hr", "legal"]],
    ["unknown agents ignored", [{ agentId: "deleted-agent", updatedAt: 9999 }, { agentId: "hr", updatedAt: 10 }], ["hr", "finance", "legal", "marketing"]],
    ["no rows", [], ["finance", "hr", "legal", "marketing"]],
  ])("orders by %s", (_name, rows, expected) => {
    expect(orderAgentsByRecency(AGENTS, rows).map((a) => a.id)).toEqual(expected);
  });
});

describe("collectRerunPrompts", () => {
  const thread = [
    { id: "u1", role: "user", content: "Does this MSA cap liability?" },
    { id: "a1", role: "assistant", content: "Yes, clause 8.2…" },
    { id: "u2", role: "user", content: "What about the indemnity?" },
    { id: "a2", role: "assistant", content: "It is mutual…" },
  ];
  const withBlank = [
    { id: "u1", role: "user", content: "  " },
    { id: "u2", role: "user", content: " real question " },
  ];

  it.each([
    ["prompt anchored on a2", thread, "prompt", "a2", ["What about the indemnity?"]],
    ["prompt anchored on a1", thread, "prompt", "a1", ["Does this MSA cap liability?"]],
    ["unknown anchor", thread, "prompt", "nope", []],
    ["no anchor", thread, "prompt", undefined, []],
    ["conversation ignores anchor", thread, "conversation", "a1", ["Does this MSA cap liability?", "What about the indemnity?"]],
    ["conversation drops blanks", withBlank, "conversation", undefined, ["real question"]],
    ["prompt on a blank turn", withBlank, "prompt", "u1", []],
  ] as const)("%s", (_name, messages, scope, anchor, expected) => {
    expect(collectRerunPrompts([...messages], scope, anchor)).toEqual(expected);
  });

  it("counts what a conversation rerun would replay", () => {
    expect(countConversationPrompts(thread)).toBe(2);
    expect(countConversationPrompts([])).toBe(0);
  });
});

describe("stashRerun / consumeRerun", () => {
  const payload: RerunPayload = {
    agentId: "finance",
    prompts: ["Summarize the indemnity clause"],
    scope: "prompt",
    fromChatId: "chat-123",
    fromTitle: "MSA liability review",
  };

  beforeEach(() => {
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("round-trips a payload once, then returns null", () => {
    stashRerun(payload);
    expect(consumeRerun()).toEqual(payload);
    expect(window.sessionStorage.getItem(RERUN_STORAGE_KEY)).toBeNull();
    expect(consumeRerun()).toBeNull();
  });

  it("keeps only the declared fields when extra keys are present", () => {
    window.sessionStorage.setItem(RERUN_STORAGE_KEY, JSON.stringify({ ...payload, extra: "ignored" }));
    expect(consumeRerun()).toEqual(payload);
  });

  it.each([
    ["garbage JSON", "{not json"],
    ["a number", "42"],
    ["a string", '"a string"'],
    ["null", "null"],
    ["missing fields", JSON.stringify({ agentId: "a" })],
    ["mistyped prompts", JSON.stringify({ ...payload, prompts: 7 })],
    ["unknown scope", JSON.stringify({ ...payload, scope: "everything" })],
    ["empty queue", JSON.stringify({ ...payload, prompts: [] })],
    ["blank prompt", JSON.stringify({ ...payload, prompts: ["ok", "   "] })],
  ])("rejects %s and clears it", (_name, raw) => {
    window.sessionStorage.setItem(RERUN_STORAGE_KEY, raw);
    expect(consumeRerun()).toBeNull();
    expect(window.sessionStorage.getItem(RERUN_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ["no window (SSR)", undefined],
    [
      "blocked sessionStorage",
      {
        sessionStorage: {
          getItem: () => {
            throw new Error("denied");
          },
          setItem: () => {
            throw new Error("denied");
          },
          removeItem: () => {
            throw new Error("denied");
          },
        },
      },
    ],
  ])("never throws with %s", (_name, win) => {
    vi.stubGlobal("window", win);
    expect(() => stashRerun(payload)).not.toThrow();
    expect(consumeRerun()).toBeNull();
  });
});
