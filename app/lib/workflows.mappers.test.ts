import { describe, expect, it } from "vitest";
import {
  mapPublishedWorkflow,
  mapRunDetail,
  mapRunEvent,
  mapRunStepAction,
  mapToolAgent,
  mapWorkflowDetail,
  mapWorkflowDraftDetail,
  mapWorkflowSummary,
  parseRunError,
  splitToolAgents,
  type FastApiRunDetail,
  type FastApiRunSummary,
  type FastApiWorkflowDraftDetail,
  type FastApiWorkflowDraftSummary,
  type FastApiWorkflowSummary,
} from "./workflows.mappers";

const workflowSummaryPayload: FastApiWorkflowSummary = {
  id: "wf-1",
  name: "Quarterly Report Pipeline",
  description: "Auto-generates quarterly reports",
  icon_name: "zap",
  visibility: "team_level",
  team_ids: ["team-1"],
  node_count: 5,
  run_count: 142,
  last_run_at: "2026-07-09T14:30:00Z",
  active_version_id: "ver-3",
  active_version_number: 3,
  created_by: "user-1",
  created_by_name: "Jane Doe",
  created_at: "2026-06-01T10:00:00Z",
  updated_at: "2026-07-09T14:30:00Z",
  can_write: true,
};

describe("mapWorkflowSummary", () => {
  it("maps timestamps to epoch ms and defaults the optional fields", () => {
    const mapped = mapWorkflowSummary(workflowSummaryPayload);
    expect(mapped).toMatchObject({ teamIds: ["team-1"], activeVersionNumber: 3, canWrite: true });
    expect(mapped.lastRunAt).toBe(Date.parse("2026-07-09T14:30:00Z"));
    const sparse = mapWorkflowSummary({
      ...workflowSummaryPayload,
      last_run_at: null,
      can_write: undefined,
      active_version_number: undefined,
    });
    expect(sparse).toMatchObject({ lastRunAt: null, canWrite: false, activeVersionNumber: null });
  });
});

describe("webhook surface", () => {
  it("carries the webhook fields and the one-time token, and defaults them off when absent", () => {
    const webhook = {
      has_webhook_token: true,
      webhook_url: "http://localhost:8000/hooks/workflows/execute",
      runs_url: "http://localhost:8000/v1/workflows/wf-1/runs",
    };
    expect(mapWorkflowDetail({ ...workflowSummaryPayload, ...webhook, active_version: null })).toMatchObject({
      hasWebhookToken: true,
      webhookUrl: webhook.webhook_url,
      runsUrl: webhook.runs_url,
      activeVersion: null,
    });
    expect(mapPublishedWorkflow({ ...workflowSummaryPayload, ...webhook, webhook_token: "tok-plain" }).webhookToken).toBe(
      "tok-plain",
    );
    expect(mapPublishedWorkflow(workflowSummaryPayload)).toMatchObject({
      hasWebhookToken: false,
      webhookUrl: null,
      webhookToken: null,
      runsUrl: null,
    });
  });
});

const draftSummaryPayload: FastApiWorkflowDraftSummary = {
  id: "draft-1",
  org_id: "org-1",
  created_by: "user-1",
  created_by_name: "Jane Doe",
  name: "Report Pipeline v2",
  icon_name: "workflow",
  node_count: 4,
  visibility: "personal",
  team_ids: [],
  head_version_id: "dv-2",
  next_version_number: 3,
  created_at: "2026-07-01T10:00:00Z",
  updated_at: "2026-07-09T09:00:00Z",
};

describe("mapWorkflowDraftDetail", () => {
  it("maps and sorts versions newest-first", () => {
    const payload: FastApiWorkflowDraftDetail = {
      ...draftSummaryPayload,
      versions: [
        {
          id: "dv-1",
          draft_id: "draft-1",
          parent_version_id: null,
          title: "v1",
          name: "Report Pipeline v2",
          description: null,
          icon_name: null,
          definition: { nodes: [] },
          node_count: 2,
          created_by: "user-1",
          created_at: "2026-07-01T10:00:00Z",
        },
        {
          id: "dv-2",
          draft_id: "draft-1",
          parent_version_id: "dv-1",
          title: "v2",
          name: "Report Pipeline v2",
          description: "with branch",
          icon_name: "zap",
          definition: { nodes: [] },
          node_count: 4,
          created_by: "user-1",
          created_at: "2026-07-09T09:00:00Z",
        },
      ],
    };
    const mapped = mapWorkflowDraftDetail(payload);
    expect(mapped.versions.map((v) => v.id)).toEqual(["dv-2", "dv-1"]);
    expect(mapped.hasWebhookToken).toBe(false);
    expect(mapped.webhookUrl).toBeNull();
    expect(mapped.versions[0]).toMatchObject({
      draftId: "draft-1",
      parentVersionId: "dv-1",
      title: "v2",
      description: "with branch",
      iconName: "zap",
      nodeCount: 4,
    });
  });

});

const runSummaryPayload: FastApiRunSummary = {
  id: "run-1",
  workflow_id: "wf-1",
  version_number: 3,
  status: "succeeded",
  trigger_type: "api",
  input: { quarter: "Q2" },
  node_count: 5,
  succeeded_count: 5,
  failed_count: 0,
  duration_ms: 12450,
  total_tokens: 8320,
  total_cost: 0.0142,
  created_by: "user-1",
  created_by_name: "Jane Doe",
  created_at: "2026-07-09T15:00:00Z",
  started_at: "2026-07-09T15:00:01Z",
  completed_at: "2026-07-09T15:00:13Z",
};

describe("mapRunDetail", () => {
  it("maps run detail with steps, including agent/condition extras and token usage", () => {
    const payload: FastApiRunDetail = {
      ...runSummaryPayload,
      workflow_name: "Quarterly Report Pipeline",
      version_id: "ver-3",
      output: "## Final report",
      error: null,
      steps: [
        {
          id: "step-1",
          node_id: "agent_1",
          node_type: "agent",
          agent_id: "agent-uuid",
          agent_name: "Data Analyst",
          status: "succeeded",
          input_data: "{}",
          output_data: "## Analysis",
          loop_index: 2,
          attempt: 3,
          error: null,
          token_usage: { prompt_tokens: 1240, completion_tokens: 890 },
          cost: 0.0058,
          drift_score: 0.92,
          drift_fsm_state: "stable",
          started_at: "2026-07-09T15:00:01Z",
          completed_at: "2026-07-09T15:00:05Z",
          duration_ms: 4200,
        },
        {
          id: "step-2",
          node_id: "cond_1",
          node_type: "condition",
          status: "succeeded",
          input_data: "## Analysis",
          output_data: null,
          routed_to: ["agent_2", "agent_3"],
          error: null,
          token_usage: null,
          cost: null,
          drift_score: null,
          drift_fsm_state: null,
          started_at: "2026-07-09T15:00:05Z",
          completed_at: "2026-07-09T15:00:05Z",
          duration_ms: 5,
        },
      ],
    };
    const mapped = mapRunDetail(payload);
    expect(mapped.workflowName).toBe("Quarterly Report Pipeline");
    expect(mapped.output).toBe("## Final report");
    expect(mapped.runError).toBeNull();
    expect(mapped.steps).toHaveLength(2);
    expect(mapped.steps[0]).toMatchObject({
      nodeId: "agent_1",
      agentName: "Data Analyst",
      loopIndex: 2,
      attempt: 3,
      tokenUsage: { promptTokens: 1240, completionTokens: 890 },
      driftScore: 0.92,
      driftFsmState: "stable",
    });
    expect(mapped.steps[1]).toMatchObject({
      nodeType: "condition",
      routedTo: ["agent_2", "agent_3"],
      tokenUsage: null,
      agentId: null,
    });
    // Older backend payloads omit loop_index/attempt - default to "not a loop, first attempt".
    expect(mapped.steps[1].loopIndex).toBeNull();
    expect(mapped.steps[1].attempt).toBe(1);
  });

  it("maps the run error both flattened and structured", () => {
    const payload: FastApiRunDetail = {
      ...runSummaryPayload,
      status: "failed",
      workflow_name: "Quarterly Report Pipeline",
      version_id: "ver-3",
      output: null,
      error: { type: "AgentExecutionError", message: "Agent timed out", source_node_id: "agent_2" },
      steps: [],
    };
    const mapped = mapRunDetail(payload);
    expect(mapped.error).toBe("Agent timed out");
    expect(mapped.runError).toEqual({
      type: "AgentExecutionError",
      message: "Agent timed out",
      sourceNodeId: "agent_2",
    });
  });

  it("defaults events and actions to [] on older backends", () => {
    const base: FastApiRunDetail = {
      ...runSummaryPayload,
      workflow_name: "Quarterly Report Pipeline",
      version_id: "ver-3",
      output: null,
      error: null,
      steps: [],
    };
    expect(mapRunDetail(base)).toMatchObject({ events: [], actions: [] });
  });
});

describe("mapRunEvent", () => {
  it("defaults nullable actor/node fields and a missing meta to empty", () => {
    const mapped = mapRunEvent({
      id: "ev-2",
      kind: "run_cancelled",
      actor_id: null,
      actor_name: null,
      node_id: null,
      meta: null,
      created_at: "2026-07-09T15:00:07Z",
    });
    expect(mapped.actorId).toBeNull();
    expect(mapped.actorName).toBeNull();
    expect(mapped.nodeId).toBeNull();
    expect(mapped.meta).toEqual({});
  });

});

describe("mapRunStepAction", () => {
  it("defaults the optional payload and truncation fields", () => {
    const mapped = mapRunStepAction({
      id: "act-2",
      step_id: null,
      node_id: "agent_1",
      sequence: 3,
      tool_name: "web_search",
      status: "no_output",
      created_at: "2026-07-09T15:00:09Z",
    });
    // step_id null = the execution that made this call was discarded by a rerun.
    expect(mapped.stepId).toBeNull();
    expect(mapped.callId).toBeNull();
    expect(mapped.arguments).toBeNull();
    expect(mapped.output).toBeNull();
    expect(mapped.error).toBeNull();
    expect(mapped.argumentsTruncated).toBe(false);
    expect(mapped.outputTruncated).toBe(false);
  });

});

describe("parseRunError", () => {
  it.each([
    [{ type: "AgentExecutionError", message: "Agent timed out", source_node_id: "agent_2" }, { type: "AgentExecutionError", message: "Agent timed out", sourceNodeId: "agent_2" }],
    [{ type: 500, message: "boom", source_node_id: "" }, { type: null, message: "boom", sourceNodeId: null }],
    [{ type: "ValidationError", detail: "bad input" }, { type: "ValidationError", message: '{"type":"ValidationError","detail":"bad input"}', sourceNodeId: null }],
    [null, null],
  ])("parses %j", (raw, expected) => {
    expect(parseRunError(raw)).toEqual(expected);
  });
});

describe("mapToolAgent", () => {
  it("defaults missing actions to [] and a missing connected flag to true", () => {
    const base = {
      id: "ta-3",
      name: "GitHub Agent",
      slug: "github",
      built_in: true,
      icon_name: null,
      description: "",
      tool_ids: ["github.list_issues"],
      providers: ["github"],
    } as Parameters<typeof mapToolAgent>[0];
    expect(mapToolAgent(base)).toMatchObject({ actions: [], connected: true, builtIn: true });
    expect(mapToolAgent({ ...base, connected: false }).connected).toBe(false);
  });
});

describe("splitToolAgents", () => {
  const entry = (id: string, slug: string, builtIn: boolean) =>
    mapToolAgent({
      id,
      name: id,
      slug,
      built_in: builtIn,
      icon_name: null,
      description: "",
      tool_ids: [],
      providers: [],
      actions: [],
    });

  it("separates the org's own tool agents from the built-in ones by built_in", () => {
    const { orgToolAgents, systemToolAgents } = splitToolAgents([
      entry("github", "github", true),
      entry("mine", "", false),
      entry("maps", "google_maps", true),
      entry("orphan", "", true),
    ]);
    expect(orgToolAgents.map((a) => a.id)).toEqual(["mine"]);
    expect(systemToolAgents.map((a) => a.id)).toEqual(["github", "maps", "orphan"]);
  });
});
