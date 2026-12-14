import { describe, expect, it } from "vitest";

import {
  collectWorkflowTools,
  describeTriggerDefinition,
  formatRunTimestamp,
  orderNodesForOverview,
  primaryTriggerSummary,
  sessionRunSummary,
  unconfiguredTriggerTarget,
  withRunStatus,
} from "./workflow-overview-logic";
import type { CanvasGraph } from "./canvas-model";
import type { RunSummary, ToolAgent } from "~/lib/workflows.mappers";

describe("describeTriggerDefinition", () => {
  it("describes weekday schedules", () => {
    expect(
      describeTriggerDefinition({
        id: "d1",
        triggerAddKind: "schedule",
        scheduleTimeLocal: "09:00",
        scheduleRepeat: "weekly",
        scheduleWeekdays: [1, 2, 3, 4, 5],
        scheduleTimezone: "EST",
      }),
    ).toEqual({ label: "Every weekday at 9:00 AM", detail: "EST" });
  });

  it("describes a weekday subset and PM times", () => {
    expect(
      describeTriggerDefinition({
        id: "d1",
        triggerAddKind: "schedule",
        scheduleTimeLocal: "14:30",
        scheduleRepeat: "weekly",
        scheduleWeekdays: [0, 6],
      }).label,
    ).toBe("Every Sun, Sat at 2:30 PM");
  });

  it("describes monthly schedules", () => {
    expect(
      describeTriggerDefinition({
        id: "d1",
        triggerAddKind: "schedule",
        scheduleRepeat: "monthly",
        scheduleDayOfMonth: 15,
        scheduleTimeLocal: "08:00",
      }).label,
    ).toBe("Monthly on day 15 at 8:00 AM");
  });

  it("falls back to a raw cron expression", () => {
    expect(
      describeTriggerDefinition({ id: "d1", triggerAddKind: "schedule", cronExpression: "0-30/15 * * * *" }),
    ).toEqual({ label: "On a schedule", detail: "0-30/15 * * * *" });
  });

  it("describes weekly schedules with no weekdays selected", () => {
    expect(
      describeTriggerDefinition({
        id: "d",
        triggerAddKind: "schedule",
        scheduleTimeLocal: "09:00",
        scheduleRepeat: "weekly",
      }),
    ).toEqual({ label: "Weekly at 9:00 AM", detail: null });
  });

  it("describes daily schedules when all 7 weekdays are selected", () => {
    expect(
      describeTriggerDefinition({
        id: "d",
        triggerAddKind: "schedule",
        scheduleTimeLocal: "09:00",
        scheduleRepeat: "weekly",
        scheduleWeekdays: [0, 1, 2, 3, 4, 5, 6],
      }).label,
    ).toBe("Every day at 9:00 AM");
  });
});

describe("primaryTriggerSummary", () => {
  it("returns null when nothing is configured", () => {
    expect(primaryTriggerSummary([{ id: "t1", x: 0, y: 0, definitions: [{ id: "d1" }] }])).toBeNull();
  });

  it("picks the first configured definition and counts extras", () => {
    const out = primaryTriggerSummary([
      { id: "t1", x: 0, y: 0, definitions: [{ id: "d0" }, { id: "d1", triggerAddKind: "webhook" }] },
      { id: "t2", x: 0, y: 0, definitions: [{ id: "d2", triggerAddKind: "schedule", scheduleTimeLocal: "09:00" }] },
    ]);
    expect(out).toMatchObject({ triggerId: "t1", definitionId: "d1", extraCount: 1 });
    expect(out?.summary.label).toBe("Webhook trigger");
  });
});

describe("unconfiguredTriggerTarget", () => {
  it("points at the first definition of a trigger with no kind (the seeded new-draft node)", () => {
    expect(
      unconfiguredTriggerTarget([{ id: "t1", x: 0, y: 0, definitions: [{ id: "d1" }] }]),
    ).toEqual({ triggerId: "t1", definitionId: "d1" });
  });

  it("skips trigger nodes that already have a kind", () => {
    expect(
      unconfiguredTriggerTarget([
        { id: "t1", x: 0, y: 0, definitions: [{ id: "d1", triggerAddKind: "webhook" }] },
        { id: "t2", x: 0, y: 0, definitions: [{ id: "d2" }] },
      ]),
    ).toEqual({ triggerId: "t2", definitionId: "d2" });
  });

  it("returns null for a trigger node carrying no definitions", () => {
    expect(unconfiguredTriggerTarget([{ id: "t1", x: 0, y: 0, definitions: [] }])).toBeNull();
  });
});

describe("orderNodesForOverview", () => {
  const graph: CanvasGraph = {
    triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
    agents: [
      { id: "a2", x: 0, y: 0 },
      { id: "a1", x: 0, y: 0 },
      { id: "orphan", x: 0, y: 0 },
    ],
    humans: [{ id: "h1", x: 0, y: 0 }],
    edges: [
      { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" },
      { id: "e2", fromKind: "agent", fromId: "a1", toKind: "human", toId: "h1" },
      { id: "e3", fromKind: "human", fromId: "h1", toKind: "agent", toId: "a2" },
    ],
  };

  it("walks the flow from triggers and appends unreachable nodes last", () => {
    expect(orderNodesForOverview(graph).map((n) => n.node.id)).toEqual(["t1", "a1", "h1", "a2", "orphan"]);
  });
});

describe("collectWorkflowTools", () => {
  const toolAgent = (id: string, providers: string[], toolIds: string[]): ToolAgent => ({
    id, name: id, slug: id, builtIn: true, iconName: null, description: "", systemPrompt: "",
    toolIds, providers, actions: [], connected: true,
  });

  it("dedupes providers across bound tool agents and flags disconnected ones", () => {
    const out = collectWorkflowTools(
      [
        { id: "n1", x: 0, y: 0, agentId: "ta1", enabledToolIds: ["g1"] },
        { id: "n2", x: 0, y: 0, agentId: "ta2", enabledToolIds: ["s1"] },
        { id: "n3", x: 0, y: 0 },
      ],
      [toolAgent("ta1", ["gmail", "slack"], ["g1"]), toolAgent("ta2", ["slack"], ["s1"])],
      ["slack"],
    );
    expect(out).toEqual([
      { provider: "gmail", connected: false },
      { provider: "slack", connected: true },
    ]);
  });

  it("skips a node with no tools enabled and treats a null feed as connected", () => {
    const out = collectWorkflowTools(
      [{ id: "n1", x: 0, y: 0, agentId: "ta1", enabledToolIds: [] }],
      [toolAgent("ta1", ["gmail"], ["g1"])],
      null,
    );
    expect(out).toEqual([]);
  });

  it("treats null connectedProviders as all connected", () => {
    const out = collectWorkflowTools(
      [{ id: "n1", x: 0, y: 0, agentId: "ta1", enabledToolIds: ["g1"] }],
      [toolAgent("ta1", ["gmail"], ["g1"])],
      null,
    );
    expect(out).toEqual([{ provider: "gmail", connected: true }]);
  });
});

describe("formatRunTimestamp", () => {
  it("formats relative timestamps", () => {
    expect(formatRunTimestamp(1_000_000, 1_000_000, "UTC")).toBe("Just now");
    expect(formatRunTimestamp(1_000_000 + 5 * 60_000, 1_000_000, "UTC")).toBe("5m ago");
    expect(formatRunTimestamp(1_000_000 + 3 * 3_600_000, 1_000_000, "UTC")).toBe("3h ago");
  });

  it("formats timestamp as 'Yesterday' when 30 hours have passed", () => {
    const thenMs = 1_000_000;
    const nowMs = thenMs + 30 * 3_600_000;
    expect(formatRunTimestamp(nowMs, thenMs, "UTC")).toBe("Yesterday");
  });

  it("formats timestamp as short date when 3+ days have passed", () => {
    const thenMs = 1_000_000;
    const nowMs = thenMs + 3 * 86_400_000;
    expect(formatRunTimestamp(nowMs, thenMs, "UTC")).toBe("Jan 1");
  });

  it("dates an older run in the viewer's time zone, not the runtime's", () => {
    // 2026-10-22 20:00 UTC is already Oct 23 in Taipei.
    const thenMs = Date.UTC(2026, 9, 22, 20);
    const nowMs = thenMs + 5 * 86_400_000;
    expect(formatRunTimestamp(nowMs, thenMs, "UTC")).toBe("Oct 22");
    expect(formatRunTimestamp(nowMs, thenMs, "Asia/Taipei")).toBe("Oct 23");
  });
});

describe("sessionRunSummary", () => {
  const seed = {
    runId: "r9",
    workflowId: "w9",
    versionNumber: 3,
    createdBy: "u9",
    createdByName: "Ada",
    createdAt: 5_000,
    startedAt: 5_000,
    completedAt: null,
  };

  it("seeds a provisional RunSummary for a just-started run", () => {
    expect(sessionRunSummary(seed, 7)).toEqual({
      id: "r9",
      workflowId: "w9",
      // Unnumbered until the backend lists it - "Run 0" would be a lie.
      runNumber: 0,
      versionNumber: 3,
      sourceDraftId: null,
      sourceDraftVersionId: null,
      status: "pending",
      triggerType: "api",
      input: null,
      nodeCount: 7,
      succeededCount: 0,
      failedCount: 0,
      durationMs: null,
      totalTokens: null,
      totalCost: null,
      createdBy: "u9",
      createdByName: "Ada",
      createdAt: 5_000,
      startedAt: 5_000,
      completedAt: null,
    });
  });
});

describe("withRunStatus", () => {
  const running: RunSummary = {
    id: "r1", workflowId: "w1", runNumber: 1, versionNumber: 1, status: "running",
    sourceDraftId: null, sourceDraftVersionId: null,
    triggerType: "api", input: null,
    nodeCount: 5, succeededCount: 0, failedCount: 0,
    durationMs: null, totalTokens: null, totalCost: null,
    createdBy: "u1", createdByName: null,
    createdAt: 1_000_000, startedAt: 1_000_000, completedAt: null,
  };

  it("reconciles node counts when the run succeeds", () => {
    const out = withRunStatus(running, "succeeded");
    expect(out).toEqual({
      ...running,
      status: "succeeded",
      succeededCount: 5,
      failedCount: 0,
    });
  });

  it.each(["failed", "cancelled"] as const)("changes only status for a %s run, leaving counts alone", (status) => {
    expect(withRunStatus(running, status)).toEqual({ ...running, status });
  });
});
