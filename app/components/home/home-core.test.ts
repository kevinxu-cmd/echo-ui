import { describe, expect, it } from "vitest";

import {
  attentionActions,
  quickAction,
  attentionPhrase,
  attentionRowState,
  opensReviewPanel,
  EDITED_CAP,
  AGENT_ROW_CAP,
  assembleStartBands,
  attentionRows,
  chatStartHref,
  deriveOnboarding,
  editedHref,
  editedRows,
  greetingFor,
  statusLine,
  type EditedRow,
  type HomeAgentCard,
  type HomeWorkflowCard,
} from "./home-core";
import type { PriorityItem } from "~/lib/priority-types";
import type { AttentionRow } from "./home-core";

function agent(id: string, overrides: Partial<HomeAgentCard> = {}): HomeAgentCard {
  return {
    id,
    name: `Agent ${id}`,
    iconName: null,
    color: null,
    blurb: "",
    tags: [],
    connectorProviders: [],
    updatedAt: null,
    runCount: 0,
    usage: 0,
    ownedByUser: false,
    publishedByName: null,
    ...overrides,
  };
}

function workflow(id: string, overrides: Partial<HomeWorkflowCard> = {}): HomeWorkflowCard {
  return {
    id,
    name: `Workflow ${id}`,
    iconName: null,
    description: "",
    graphShape: null,
    triggerKinds: [],
    cronExpression: null,
    cronTimezone: null,
    nodeCount: 0,
    connectorProviders: [],
    lastRunAt: null,
    updatedAt: 0,
    runCount: 0,
    ownedByUser: false,
    publishedByName: null,
    ...overrides,
  };
}

describe("deriveOnboarding", () => {
  it("maps each count to its step", () => {
    const result = deriveOnboarding({
      agentCount: 2,
      documentCount: 0,
      chatCount: 5,
      workflowCount: 0,
    });
    expect(result.steps).toEqual([
      { key: "run-task", done: true, required: true },
      { key: "add-knowledge", done: false, required: true },
      { key: "create-agent", done: true, required: false },
      { key: "build-workflow", done: false, required: false },
    ]);
    expect(result.doneCount).toBe(2);
    expect(result.complete).toBe(false);
    expect(result.requiredDoneCount).toBe(1);
    expect(result.requiredComplete).toBe(false);
  });

  it("counts an unknown (failed fetch) as done, so an outage never forces setup", () => {
    const result = deriveOnboarding({
      agentCount: 0,
      documentCount: null,
      chatCount: null,
      workflowCount: 0,
    });
    expect(result.requiredComplete).toBe(true);
  });

  it("finishes setup on chat and a file, whatever the optional steps say", () => {
    const result = deriveOnboarding({
      agentCount: 0,
      documentCount: 3,
      chatCount: 1,
      workflowCount: 0,
    });
    expect(result.requiredCount).toBe(2);
    expect(result.requiredComplete).toBe(true);
    expect(result.complete).toBe(false);
  });

  it("completes when all four steps are done", () => {
    const result = deriveOnboarding({
      agentCount: 1,
      documentCount: 1,
      chatCount: 1,
      workflowCount: 1,
    });
    expect(result.doneCount).toBe(4);
    expect(result.complete).toBe(true);
  });
});

describe("chatStartHref", () => {
  it.each([
    ["agent-1", "/chat?source=agent%3Aagent-1"],
    ["a b/c", "/chat?source=agent%3Aa+b%2Fc"],
    [null, "/chat"],
    [undefined, "/chat"],
  ])("%s → %s", (id, expected) => {
    expect(chatStartHref(id)).toBe(expected);
  });
});

describe("attentionRows", () => {
  const item = (id: string, kind: PriorityItem["kind"], title = id): PriorityItem => ({
    id,
    group: kind === "waiting" || kind === "failed" ? "workflow" : "chats",
    kind,
    title,
    href: `/x/${id}`,
    at: 1,
  });

  it("keeps Priority's ranking and puts preparing agents last, alphabetically", () => {
    const rows = attentionRows({
      priorityItems: [item("run:1", "waiting"), item("run:2", "failed"), item("chat:3", "severeDrift")],
      preparingAgents: [
        { id: "b", name: "Bravo" },
        { id: "a", name: "Alpha" },
      ],
    });
    expect(rows.map((r) => r.id)).toEqual(["run:1", "run:2", "chat:3", "agent:a", "agent:b"]);
    expect(rows.map((r) => r.kind)).toEqual([
      "waiting",
      "failed",
      "severeDrift",
      "preparing",
      "preparing",
    ]);
  });

  it("links a preparing agent to its library page and gives it no age", () => {
    const [row] = attentionRows({
      priorityItems: [],
      preparingAgents: [{ id: "a 1", name: "Atlas" }],
    });
    expect(row).toEqual({
      id: "agent:a 1",
      kind: "preparing",
      title: "Atlas",
      href: "/agent-library/a%201",
      at: null,
    });
  });

  it("carries what a run action needs", () => {
    const [row] = attentionRows({
      priorityItems: [
        {
          ...item("run:1", "waiting"),
          runId: "1",
          createdBy: "me",
          waitingStep: { id: "s1", nodeType: "checkpoint" },
        },
      ],
      preparingAgents: [],
    });
    expect(row).toMatchObject({
      runId: "1",
      createdBy: "me",
      waitingStep: { id: "s1", nodeType: "checkpoint" },
    });
  });

});

describe("quickAction", () => {
  const base: AttentionRow = {
    id: "run:r1",
    kind: "waiting",
    title: "Invoice sync",
    href: "/runs/r1",
    at: 0,
    runId: "r1",
    createdBy: "me",
    waitingStep: { id: "s1", nodeType: "checkpoint" },
  };
  const at = (nodeType: string) => quickAction({ ...base, waitingStep: { id: "s1", nodeType } }, "me");

  it("finishes approvals, uploads, downloads and failures in one click", () => {
    expect(at("checkpoint")).toBe("approve");
    expect(at("file_upload")).toBe("upload");
    expect(at("file_download")).toBe("download");
    expect(quickAction({ ...base, kind: "failed", waitingStep: undefined }, "me")).toBe("retry");
  });

  it("has none for an agent's inputs, a wait with no step, other people's runs or chats", () => {
    expect(at("agent")).toBeNull();
    expect(quickAction({ ...base, waitingStep: undefined }, "me")).toBeNull();
    expect(quickAction(base, "someone-else")).toBeNull();
    expect(quickAction(base, null)).toBeNull();
    expect(quickAction({ ...base, kind: "severeDrift", runId: undefined }, "me")).toBeNull();
  });

  it("has none for an email approval: nobody sends an email unread", () => {
    expect(quickAction({ ...base, waitingStep: { id: "s1", nodeType: "checkpoint", reviewFormat: "email" } }, "me")).toBeNull();
  });
});

describe("attentionActions", () => {
  const base: AttentionRow = {
    id: "run:1",
    kind: "waiting",
    title: "Invoices",
    href: "/workflow/w1?tab=runs&run=1",
    at: 1,
    runId: "1",
    createdBy: "me",
    waitingStep: { id: "s1", nodeType: "checkpoint" },
  };
  const SAVE = "Choose where to save";
  const kinds = (row: AttentionRow, viewer: string | null = "me") =>
    attentionActions(row, viewer, SAVE).map((action) => action.kind);
  const labels = (row: AttentionRow, viewer: string | null = "me") =>
    attentionActions(row, viewer, SAVE).map((action) => action.label);

  it("lets the run's creator reject or approve a checkpoint, approve last", () => {
    expect(labels(base)).toEqual(["Reject", "Approve"]);
  });

  it("sends an email approval to its review instead of deciding it in one click", () => {
    expect(
      attentionActions({ ...base, waitingStep: { id: "s1", nodeType: "checkpoint", reviewFormat: "email" } }, "me", SAVE),
    ).toEqual([{ kind: "link", label: "Review", href: base.href, primary: true, ariaLabel: "Review Invoices" }]);
  });

  it("decides an email approval where the email itself is shown", () => {
    const row: AttentionRow = { ...base, waitingStep: { id: "s1", nodeType: "checkpoint", reviewFormat: "email" } };
    expect(attentionActions(row, "me", SAVE, true).map((action) => action.label)).toEqual(["Reject", "Approve"]);
  });

  it("asks for the file on an upload step instead of a yes", () => {
    expect(kinds({ ...base, waitingStep: { id: "s1", nodeType: "file_upload" } })).toEqual([
      "upload",
    ]);
  });

  it("never offers approve or reject on an agent waiting for inputs, which the backend refuses", () => {
    expect(attentionActions({ ...base, waitingStep: { id: "s1", nodeType: "agent" } }, "me", SAVE)).toEqual([
      { kind: "link", label: "View run", href: base.href },
    ]);
  });

  it("falls back to viewing the run for anyone else, or when the step is unknown", () => {
    const viewOnly = [{ kind: "link", label: "View run", href: base.href }];
    expect(attentionActions(base, "someone-else", SAVE)).toEqual(viewOnly);
    expect(attentionActions(base, null, SAVE)).toEqual(viewOnly);
    expect(attentionActions({ ...base, waitingStep: undefined }, "me", SAVE)).toEqual(viewOnly);
  });

  it("offers a failure's creator a retry beside the failure itself", () => {
    const failed: AttentionRow = { ...base, kind: "failed", waitingStep: undefined };
    expect(labels(failed)).toEqual(["View failure", "Retry"]);
    expect(labels(failed, "someone-else")).toEqual(["View failure"]);
  });

  it("links chats and agents to where they are dealt with", () => {
    const chat: AttentionRow = { id: "chat:c", kind: "severeDrift", title: "Q3", href: "/logs/c", at: 1 };
    expect(attentionActions(chat, "me", SAVE)).toEqual([{ kind: "link", label: "View chat", href: "/logs/c" }]);
    expect(labels({ ...chat, kind: "assistantRefusal" })).toEqual(["View chat"]);
    const agent: AttentionRow = {
      id: "agent:a",
      kind: "preparing",
      title: "Atlas",
      href: "/agent-library/a",
      at: null,
    };
    expect(attentionActions(agent, "me", SAVE)).toEqual([
      { kind: "link", label: "Open agent", href: "/agent-library/a" },
    ]);
  });
});

describe("editedRows", () => {
  const workflow_ = (id: string, editedAt: number): EditedRow => ({
    kind: "workflow",
    id,
    title: `Workflow ${id}`,
    agentId: null,
    iconName: "Workflow",
    editedAt,
  });
  const agentRow = (id: string, editedAt: number): EditedRow => ({
    kind: "agent",
    id,
    title: `Agent ${id}`,
    agentId: id,
    iconName: null,
    editedAt,
  });

  it("sorts most recently edited first and caps at six", () => {
    const rows = editedRows([1, 5, 3, 7, 2, 6, 4].map((n) => agentRow(String(n), n)));
    expect(rows).toHaveLength(EDITED_CAP);
    expect(rows.map((r) => r.editedAt)).toEqual([7, 6, 5, 4, 3, 2]);
  });

  it("returns everything under the cap without mutating input", () => {
    const rows_ = [agentRow("a", 1), agentRow("b", 2)];
    const rows = editedRows(rows_);
    expect(rows.map((r) => r.id)).toEqual(["b", "a"]);
    expect(rows_.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("keeps a slot for a kind the other kind outranks on recency", () => {
    // Six freshly-edited workflows would otherwise take every slot.
    const rows = editedRows([
      ...[10, 11, 12, 13, 14, 15].map((n) => workflow_(`w${n}`, n)),
      agentRow("a1", 2),
      agentRow("a2", 1),
    ]);
    expect(rows).toHaveLength(EDITED_CAP);
    // Two kinds over a cap of six means an even three-and-three split.
    expect(rows.filter((r) => r.kind === "agent").map((r) => r.id)).toEqual(["a1", "a2"]);
    expect(rows.filter((r) => r.kind === "workflow")).toHaveLength(4);
    // Guaranteed rows still sit in recency order, not pinned to the top.
    expect(rows.map((r) => r.editedAt)).toEqual([15, 14, 13, 12, 2, 1]);
  });

  it("lets recency keep the majority rather than splitting the cap evenly", () => {
    // Six workflows and four agents, every workflow newer. A floor of two keeps
    // agents present without pretending the week was spent on them; an even
    // three-and-three split would have overridden recency entirely.
    const rows = editedRows([
      ...[20, 21, 22, 23, 24, 25].map((n) => workflow_(`w${n}`, n)),
      ...[1, 2, 3, 4].map((n) => agentRow(`a${n}`, n)),
    ]);
    expect(rows.filter((r) => r.kind === "workflow")).toHaveLength(4);
    expect(rows.filter((r) => r.kind === "agent").map((r) => r.id)).toEqual(["a4", "a3"]);
    expect(rows.map((r) => r.editedAt)).toEqual([25, 24, 23, 22, 4, 3]);
  });

  it("spends no more than the cap", () => {
    const rows = editedRows([agentRow("a1", 9), agentRow("a2", 8), workflow_("w1", 7)], 2);
    // The floor clamps to the fair share, so agents cannot eat a cap of two
    // just for sorting first in EDITED_KIND_ORDER.
    expect(rows.map((r) => r.id)).toEqual(["a1", "w1"]);
  });

  it("degrades to pure recency when the cap is too small to floor anything", () => {
    const rows = editedRows([workflow_("w1", 9), agentRow("a1", 8)], 1);
    expect(rows.map((r) => r.id)).toEqual(["w1"]);
  });

  it("breaks ties deterministically by title then kind", () => {
    const first = editedRows([agentRow("a", 5), workflow_("w", 5)]);
    const second = editedRows([workflow_("w", 5), agentRow("a", 5)]);
    expect(first.map((r) => r.id)).toEqual(second.map((r) => r.id));
    expect(first.map((r) => r.title)).toEqual(["Agent a", "Workflow w"]);
  });
});

describe("editedHref", () => {
  it.each([
    [{ kind: "agent", id: "a1" }, "/agent-library/a1"],
    [{ kind: "workflow", id: "w1" }, "/workflow/w1"],
    [{ kind: "agent", id: "a/b" }, "/agent-library/a%2Fb"],
  ] as const)("%j → %s", (row, expected) => {
    expect(editedHref(row)).toBe(expected);
  });
});

describe("assembleStartBands", () => {
  it("puts pinned cards first within their own row", () => {
    const bands = assembleStartBands({
      pins: ["w1", "a2"],
      chatAgents: [agent("a1"), agent("a2")],
      workflows: [workflow("w0", { updatedAt: 5 }), workflow("w1")],
      recentAgentIds: [],
    });
    // A pinned workflow no longer outranks an unpinned agent - they are
    // different rows now, so each pin only reorders its own row.
    expect(bands.agents.map((c) => c.id)).toEqual(["a2", "a1"]);
    expect(bands.agents[0]).toMatchObject({ kind: "agent", pinned: true });
    expect(bands.agents[1]).toMatchObject({ kind: "agent", pinned: false });
    expect(bands.workflows.map((c) => c.id)).toEqual(["w1", "w0"]);
    expect(bands.workflows[0]).toMatchObject({ kind: "workflow", pinned: true });
  });

  it("drops unknown and duplicate pin ids", () => {
    const bands = assembleStartBands({
      pins: ["ghost", "a1", "a1"],
      chatAgents: [agent("a1")],
      workflows: [],
      recentAgentIds: [],
    });
    expect(bands.agents.map((c) => c.id)).toEqual(["a1"]);
    expect(bands.agents[0]?.pinned).toBe(true);
    expect(bands.workflows).toEqual([]);
  });

  it("orders unpinned agents by recency, then usage, then name", () => {
    const bands = assembleStartBands({
      pins: [],
      chatAgents: [
        agent("cold-low", { name: "Zeta", usage: 1 }),
        agent("cold-high", { name: "Alpha", usage: 9 }),
        agent("recent-2", { usage: 0 }),
        agent("recent-1", { usage: 0 }),
        agent("cold-tie", { name: "Beta", usage: 9 }),
      ],
      workflows: [],
      // recent-1 appears first (most recent chat) and again later - first
      // appearance wins.
      recentAgentIds: ["recent-1", "recent-2", "recent-1"],
      agentCap: 5,
    });
    expect(bands.agents.map((c) => c.id)).toEqual([
      "recent-1",
      "recent-2",
      "cold-high", // usage 9, name Alpha
      "cold-tie", // usage 9, name Beta
      "cold-low",
    ]);
  });

  it("orders workflows newest updated first", () => {
    const bands = assembleStartBands({
      pins: [],
      chatAgents: [agent("a1")],
      workflows: [
        workflow("w-old", { updatedAt: 10 }),
        workflow("w-new", { updatedAt: 30 }),
        workflow("w-mid", { updatedAt: 20 }),
      ],
      recentAgentIds: [],
    });
    expect(bands.workflows.map((c) => c.id)).toEqual(["w-new", "w-mid", "w-old"]);
  });

  it("caps each row independently and reports the totals behind them", () => {
    const bands = assembleStartBands({
      pins: [],
      chatAgents: Array.from({ length: 7 }, (_, i) => agent(`a${i}`)),
      workflows: Array.from({ length: 6 }, (_, i) => workflow(`w${i}`, { updatedAt: i })),
      recentAgentIds: [],
    });
    expect(bands.agents).toHaveLength(AGENT_ROW_CAP);
    expect(bands.workflows).toHaveLength(3);
    // The "all" links need the real totals, not the capped lengths.
    expect(bands.agentTotal).toBe(7);
    expect(bands.workflowTotal).toBe(6);
  });

  it("keeps a pinned card that would otherwise fall past the cap", () => {
    const bands = assembleStartBands({
      pins: ["a6"],
      chatAgents: Array.from({ length: 7 }, (_, i) => agent(`a${i}`)),
      workflows: [],
      recentAgentIds: [],
    });
    expect(bands.agents[0]?.id).toBe("a6");
    expect(bands.agents).toHaveLength(AGENT_ROW_CAP);
  });

  it("honors custom caps and is stable for identical inputs", () => {
    const input = {
      pins: ["a1"],
      chatAgents: [agent("a1"), agent("a2")],
      workflows: [workflow("w1"), workflow("w2", { updatedAt: 9 })],
      recentAgentIds: ["a2"],
      agentCap: 1,
      workflowCap: 1,
    };
    const first = assembleStartBands(input);
    expect(first.agents.map((c) => c.id)).toEqual(["a1"]);
    expect(first.workflows.map((c) => c.id)).toEqual(["w2"]);
    expect(assembleStartBands(input)).toEqual(first);
  });

});

describe("greetingFor", () => {
  it.each([
    [2, "Jordan", "Good evening,\nJordan"],
    [5, "Jordan", "Good morning,\nJordan"],
    [11, "Jordan", "Good morning,\nJordan"],
    [12, "Jordan", "Good afternoon,\nJordan"],
    [17, "Jordan", "Good afternoon,\nJordan"],
    [18, "Jordan", "Good evening,\nJordan"],
    [9, null, "Good morning"],
    [9, "  ", "Good morning"],
    [null, "Jordan", "Welcome back,\nJordan"],
    [null, null, "Welcome back"],
  ])("hour %s, name %j → %s", (hour, name, expected) => {
    expect(greetingFor(hour, name)).toBe(expected);
  });
});

describe("statusLine", () => {
  it.each([
    [{ readyAgentCount: 3, workflowCount: 2, attentionCount: 1 }, "3 agents ready · 2 workflows · 1 needs you"],
    [{ readyAgentCount: 1, workflowCount: 1, attentionCount: 0 }, "1 agent ready · 1 workflow · all clear"],
    [{ readyAgentCount: 0, workflowCount: 0, attentionCount: 2 }, "No agents ready yet · 2 need you"],
  ])("%j → %s", (input, expected) => {
    expect(statusLine(input)).toBe(expected);
  });
});

describe("attentionPhrase", () => {
  const run: AttentionRow = {
    id: "run:1",
    kind: "waiting",
    title: "Invoices",
    href: "/runs/1",
    at: 1,
    runId: "1",
    waitingStep: { id: "s1", nodeType: "file_upload" },
  };

  it("names the step once the preview knows it", () => {
    expect(attentionPhrase(run, "Upload statement")).toBe("Needs a file at Upload statement");
    expect(attentionPhrase(run, null)).toBe("Needs a file");
    const agent: AttentionRow = { ...run, waitingStep: { id: "s1", nodeType: "agent" } };
    expect(attentionPhrase(agent, "Draft reply")).toBe("Needs your input at Draft reply");
    expect(attentionPhrase(agent, null)).toBe("Needs your input");
    expect(attentionPhrase({ ...run, kind: "failed" }, "Score lead")).toBe("Failed at Score lead");
  });

  it("tells a re-paused run from the state that was decided", () => {
    const later = { ...run, at: 2, waitingStep: { id: "s2", nodeType: "checkpoint" } };
    expect(attentionRowState(later)).not.toBe(attentionRowState(run));
    expect(attentionRowState({ ...run })).toBe(attentionRowState(run));
  });

  it("opens only workflow runs in the review panel", () => {
    expect(opensReviewPanel(run)).toBe(true);
    expect(opensReviewPanel({ ...run, runId: undefined })).toBe(false);
    expect(opensReviewPanel({ ...run, kind: "severeDrift" })).toBe(false);
  });
});
