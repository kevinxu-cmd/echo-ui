import { describe, expect, it } from "vitest";

import {
  alsoCalled,
  describeAgentChanges,
  describeWorkflowChanges,
  draftFamily,
  modelLabel,
  needsTimeOfDay,
  suggestNames,
  textDelta,
  toolLabel,
  toolProviders,
  versionLabel,
  type AgentSnapshot,
  type PublishedIdentity,
} from "./publish-identity";

function item(id: string, overrides: Partial<PublishedIdentity> = {}): PublishedIdentity {
  return { id, name: `Item ${id}`, sourceDraftId: null, sourceVersionId: null, publishedAt: 0, ...overrides };
}

const NOV_13_11AM = Date.UTC(2026, 10, 13, 11, 15);
const NOV_13_4PM = Date.UTC(2026, 10, 13, 16, 2);
const NOV_14 = Date.UTC(2026, 10, 14, 9, 0);

describe("versionLabel", () => {
  const versions = [
    { id: "ver-1", title: "v1" },
    { id: "ver-3", title: "  v3 " },
  ];
  it("is the title of the draft version it was published from", () => {
    expect(versionLabel({ sourceVersionId: "ver-3" }, versions)).toBe("v3");
  });
  it("is null when the source version is unknown or not listed", () => {
    expect(versionLabel({ sourceVersionId: null }, versions)).toBeNull();
    expect(versionLabel({ sourceVersionId: "gone" }, versions)).toBeNull();
  });
});

describe("draftFamily", () => {
  it("lists every publish of the draft, newest first, and nothing for a null draft", () => {
    const items = [
      item("a", { sourceDraftId: "d1", publishedAt: 1 }),
      item("b", { sourceDraftId: "d2", publishedAt: 9 }),
      item("c", { sourceDraftId: "d1", publishedAt: 3 }),
    ];
    expect(draftFamily(items, "d1").map((i) => i.id)).toEqual(["c", "a"]);
    expect(draftFamily(items, null)).toEqual([]);
  });
});

describe("alsoCalled", () => {
  it("finds items from other drafts with the same name, ignoring case and spacing", () => {
    const me = item("me", { name: "Booking Advice", sourceDraftId: "d1" });
    const items = [
      me,
      item("sibling", { name: "Booking Advice", sourceDraftId: "d1" }),
      item("theirs", { name: " booking  ADVICE", sourceDraftId: "d2", publishedAt: 5 }),
      item("import", { name: "Booking advice", sourceDraftId: null, publishedAt: 2 }),
      item("other", { name: "Mail Sorter", sourceDraftId: "d3" }),
    ];
    expect(alsoCalled(items, me).map((i) => i.id)).toEqual(["theirs", "import"]);
  });
});

describe("needsTimeOfDay", () => {
  it("is true when a sibling or a same-name item was published the same day", () => {
    const a = item("a", { sourceDraftId: "d1", publishedAt: NOV_13_11AM });
    const b = item("b", { sourceDraftId: "d1", publishedAt: NOV_13_4PM });
    expect(needsTimeOfDay(a, [a, b], "UTC")).toBe(true);
    const named = item("n", { name: "Item a", sourceDraftId: "d9", publishedAt: NOV_13_4PM });
    expect(needsTimeOfDay(a, [a, named], "UTC")).toBe(true);
  });
  it("is false across days or for unrelated items", () => {
    const a = item("a", { sourceDraftId: "d1", publishedAt: NOV_13_11AM });
    expect(needsTimeOfDay(a, [a, item("b", { sourceDraftId: "d1", publishedAt: NOV_14 })], "UTC")).toBe(false);
    expect(needsTimeOfDay(a, [a, item("c", { sourceDraftId: "d2", publishedAt: NOV_13_4PM })], "UTC")).toBe(false);
  });
});

describe("textDelta", () => {
  it.each([
    ["abc", "abc", 0, 0],
    ["abc", "abXc", 1, 0],
    ["hello world", "hello", 0, 6],
    ["one two", "one three", 4, 2],
  ])("%j -> %j adds %i and removes %i", (before, after, added, removed) => {
    expect(textDelta(before, after)).toEqual({ added, removed });
  });
});

describe("describeAgentChanges", () => {
  const base: AgentSnapshot = {
    model: "gemini/flash",
    prompt: "Draft advice.",
    description: "Drafts advice",
    tags: ["tool"],
    tools: ["pdf.read", "maps.search"],
    temperature: 0.2,
    maxTokens: 1000,
  };
  it("is empty for identical snapshots, whatever the tag order", () => {
    expect(describeAgentChanges(base, { ...base, tags: ["tool"] })).toEqual([]);
  });
  it("does not count a draft's inherited default model or settings as a change", () => {
    expect(describeAgentChanges(base, { ...base, model: "", temperature: null, maxTokens: null })).toEqual([]);
  });
  it("lists model, tools, prompt, description, tags and settings, most salient first", () => {
    const after: AgentSnapshot = {
      model: "gemini/pro",
      prompt: "Draft short advice.",
      description: "Drafts advice ",
      tags: ["tool", "sales"],
      tools: ["pdf.read", "gmail.send"],
      temperature: 0.4,
      maxTokens: 1000,
    };
    expect(describeAgentChanges(base, after)).toEqual([
      { kind: "model", from: "gemini/flash", to: "gemini/pro" },
      { kind: "toolsAdded", tools: ["gmail.send"] },
      { kind: "toolsRemoved", tools: ["maps.search"] },
      { kind: "prompt", added: 6, removed: 0 },
      { kind: "tags" },
      { kind: "settings" },
    ]);
  });
});

describe("describeWorkflowChanges", () => {
  const trigger = { id: "t1", type: "trigger", trigger_types: ["webhook"], edges: [] };
  const before = { nodes: [trigger, { id: "a1", type: "agent", agent_id: "ag-1" }] };
  it("is empty for the same definition", () => {
    expect(describeWorkflowChanges(before, structuredClone(before))).toEqual([]);
  });
  it("reports a trigger change, nodes added and removed, and agents swapped by name", () => {
    const after = {
      nodes: [
        { ...trigger, trigger_types: ["cron"], cron_expression: "0 7 * * 1-5" },
        { id: "a2", type: "agent", agent_id: "ag-2" },
        { id: "c1", type: "checkpoint" },
      ],
    };
    const names: Record<string, string> = { "ag-1": "Mail Sorter", "ag-2": "PDF BC Extractor" };
    expect(describeWorkflowChanges(before, after, (id) => names[id] ?? id)).toEqual([
      { kind: "trigger" },
      { kind: "nodesAdded", count: 2 },
      { kind: "nodesRemoved", count: 1 },
      { kind: "agentsAdded", agents: ["PDF BC Extractor"] },
      { kind: "agentsRemoved", agents: ["Mail Sorter"] },
    ]);
  });
  it("tolerates missing or malformed definitions", () => {
    expect(describeWorkflowChanges(null, { nodes: "nope" })).toEqual([]);
  });
});

describe("labels", () => {
  it("shortens a model id to its last segment", () => {
    expect(modelLabel("gemini/gemini-3.1-flash-lite")).toBe("gemini-3.1-flash-lite");
    expect(modelLabel("gpt-5")).toBe("gpt-5");
  });
  it("reads a tool id as words", () => {
    expect(toolLabel("gmail.send_email")).toBe("Gmail send email");
  });
  it("lists each tool provider once, in first-seen order", () => {
    expect(toolProviders(["gmail.send", "pdf.read", "gmail.search", ""])).toEqual(["gmail", "pdf"]);
  });
});

describe("suggestNames", () => {
  it("builds names from traits the look-alike does not share, skipping taken ones, at most two", () => {
    expect(
      suggestNames("Invoice Intake", ["Schedule", "Finance", "Ops"], ["Webhook", "finance"], ["Invoice Intake (Ops)"]),
    ).toEqual(["Invoice Intake (Schedule)"]);
    expect(suggestNames("X", ["a", "b", "c"], [], [])).toEqual(["X (a)", "X (b)"]);
  });
  it("suggests nothing for a blank name", () => {
    expect(suggestNames("  ", ["a"], [], [])).toEqual([]);
  });
});
