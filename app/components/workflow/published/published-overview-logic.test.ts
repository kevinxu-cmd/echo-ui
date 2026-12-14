import { describe, expect, it } from "vitest";

import type { CanvasAgent } from "~/components/workflow/canvas-model";
import type { RunSummary, ToolAgent, WorkflowRunStatus } from "~/lib/workflows.mappers";
import {
  collectWorkflowConnectors,
  deriveReliability,
  isWriteTool,
  OUTCOME_STRIP_SIZE,
} from "./published-overview-logic";

function agentNode(overrides: Partial<CanvasAgent> = {}): CanvasAgent {
  return { id: "a1", x: 0, y: 0, ...overrides };
}

function toolAgent(overrides: Partial<ToolAgent> = {}): ToolAgent {
  return {
    id: "ta-1",
    name: "HubSpot",
    slug: "hubspot",
    builtIn: true,
    iconName: null,
    description: "",
    systemPrompt: "",
    toolIds: [],
    providers: ["hubspot"],
    actions: [],
    connected: true,
    ...overrides,
  };
}

function run(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: "r1",
    workflowId: "w1",
    runNumber: 1,
    versionNumber: 4,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "api",
    input: null,
    nodeCount: 3,
    succeededCount: 3,
    failedCount: 0,
    durationMs: 60_000,
    totalTokens: 1000,
    totalCost: 0.25,
    createdBy: "u1",
    createdByName: null,
    createdAt: 1_000_000,
    startedAt: 1_000_000,
    completedAt: 1_060_000,
    ...overrides,
  };
}

describe("isWriteTool", () => {
  it("classifies registry ids by the action verb", () => {
    expect(isWriteTool("hubspot.add_note")).toBe(true);
    expect(isWriteTool("slack.send_message")).toBe(true);
    expect(isWriteTool("google_sheets.append_values")).toBe(true);
    expect(isWriteTool("okta.suspend_user")).toBe(true);
    expect(isWriteTool("hubspot.list_deals")).toBe(false);
    expect(isWriteTool("slack.read_channel")).toBe(false);
    expect(isWriteTool("github.search_code")).toBe(false);
    expect(isWriteTool("bigquery.run_query")).toBe(false);
  });

  it("hardcodes arbitrary-execution tools as write-capable", () => {
    expect(isWriteTool("databricks.execute_sql")).toBe(true);
    expect(isWriteTool("supabase.execute_sql")).toBe(true);
    expect(isWriteTool("databricks.run_job")).toBe(true);
    expect(isWriteTool("http.request")).toBe(true);
  });

  it("treats credential-less dotless tools as read-only", () => {
    expect(isWriteTool("web_search")).toBe(false);
  });
});

describe("collectWorkflowConnectors", () => {
  const research = toolAgent({
    id: "ta-research",
    name: "Web Research",
    slug: "web-research",
    providers: [],
    iconName: null,
    toolIds: ["web_search"],
  });
  const hubspot = toolAgent({
    id: "ta-hubspot",
    name: "HubSpot",
    toolIds: ["hubspot.list_deals", "hubspot.add_note"],
  });

  it("yields one entry per connector, not per tool, in first-appearance order", () => {
    const connectors = collectWorkflowConnectors(
      [
        agentNode({ id: "n1", agentId: "ta-research", enabledToolIds: ["web_search"] }),
        agentNode({ id: "n2", agentId: "ta-hubspot", enabledToolIds: ["hubspot.list_deals", "hubspot.add_note"] }),
      ],
      [hubspot, research],
    );
    expect(connectors.map((c) => c.label)).toEqual(["Web Research", "HubSpot"]);
    expect(connectors.map((c) => c.writes)).toEqual([false, true]);
    expect(connectors[1].iconSlug).toBe("hubspot");
    expect(connectors[0].iconSlug).toBe("web-research");
  });

  it("marks a connector as writing when ANY node enables a write action", () => {
    const connectors = collectWorkflowConnectors(
      [
        // Read-only here — only list_deals enabled...
        agentNode({ id: "n1", agentId: "ta-hubspot", enabledToolIds: ["hubspot.list_deals"] }),
        // ...but this node enables everything, so the connector writes.
        agentNode({ id: "n2", agentId: "ta-hubspot", enabledToolIds: ["hubspot.list_deals", "hubspot.add_note"] }),
      ],
      [hubspot],
    );
    expect(connectors).toHaveLength(1);
    expect(connectors[0].writes).toBe(true);
  });

  it("reports read-only when no node enables a write action", () => {
    const connectors = collectWorkflowConnectors(
      [agentNode({ id: "n1", agentId: "ta-hubspot", enabledToolIds: ["hubspot.list_deals"] })],
      [hubspot],
    );
    expect(connectors.map((c) => c.writes)).toEqual([false]);
  });

  it("drops a node with no tools enabled, and nodes without a tool agent", () => {
    const connectors = collectWorkflowConnectors(
      [
        agentNode({ id: "n1" }),
        agentNode({
          id: "n2",
          agentId: "ta-hubspot",
          enabledToolIds: [],
        }),
      ],
      [hubspot],
    );
    expect(connectors).toEqual([]);
  });

  it("surfaces web search on a library agent, which no tool agent owns", () => {
    const connectors = collectWorkflowConnectors(
      [agentNode({ id: "n1", agentId: "agent-writer", enabledToolIds: ["web_search"] })],
      [hubspot],
    );
    expect(connectors).toEqual([
      { id: "builtin:web_search", iconSlug: "web_search", label: "Web search", writes: false },
    ]);
  });

  it("dedupes web search across every library agent that enables it", () => {
    const connectors = collectWorkflowConnectors(
      [
        agentNode({ id: "n1", agentId: "agent-writer", enabledToolIds: ["web_search"] }),
        agentNode({ id: "n2", agentId: "agent-editor", enabledToolIds: ["web_search"] }),
      ],
      [hubspot],
    );
    expect(connectors).toHaveLength(1);
  });

  it("lets the Web Research tool agent stand for its own web search, not a second tile", () => {
    const connectors = collectWorkflowConnectors(
      [agentNode({ id: "n1", agentId: "ta-research", enabledToolIds: ["web_search"] })],
      [research],
    );
    expect(connectors.map((c) => c.label)).toEqual(["Web Research"]);
  });
});

describe("deriveReliability", () => {
  it("computes rate/median/p95/means over terminal runs only", () => {
    const runs = [
      run({ id: "r1", durationMs: 10_000, totalCost: 0.1, totalTokens: 100 }),
      run({ id: "r2", durationMs: 20_000, totalCost: 0.3, totalTokens: 300 }),
      run({ id: "r3", status: "failed", durationMs: 90_000, totalCost: null, totalTokens: null }),
      run({ id: "r4", status: "running", durationMs: null }),
      run({ id: "r5", status: "waiting", durationMs: null }),
    ];
    const stats = deriveReliability(runs);
    expect(stats.sampleSize).toBe(3);
    expect(stats.successRate).toBeCloseTo(2 / 3);
    expect(stats.medianDurationMs).toBe(20_000);
    expect(stats.p95DurationMs).toBe(90_000);
    expect(stats.meanCost).toBeCloseTo(0.2);
    expect(stats.meanTokens).toBe(200);
  });

  it("caps the outcome strip and orders it oldest-first for newest-right rendering", () => {
    const statuses: WorkflowRunStatus[] = ["succeeded", "failed", "waiting"];
    const runs = Array.from({ length: 30 }, (_, i) =>
      run({ id: `r${i}`, status: statuses[i % 3], createdAt: i }),
    );
    const stats = deriveReliability(runs);
    expect(stats.recentOutcomes).toHaveLength(OUTCOME_STRIP_SIZE);
    // Newest run (createdAt 29, status index 29 % 3 = 2 -> waiting) is LAST.
    expect(stats.recentOutcomes[OUTCOME_STRIP_SIZE - 1]).toBe("waiting");
    expect(stats.recentFailed).toBe(8);
    expect(stats.recentWaiting).toBe(8);
  });

  it("returns nulls on an empty window", () => {
    const stats = deriveReliability([]);
    expect(stats.successRate).toBeNull();
    expect(stats.medianDurationMs).toBeNull();
    expect(stats.p95DurationMs).toBeNull();
    expect(stats.meanCost).toBeNull();
    expect(stats.recentOutcomes).toEqual([]);
  });
});
