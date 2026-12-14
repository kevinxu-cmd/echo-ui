import { describe, expect, it, vi } from "vitest";

import type { CanvasFileUpload, CanvasGraph } from "~/components/workflow/canvas-model";
import {
  AUTO_LAYOUT_ORIGIN,
  AUTO_LAYOUT_X_PAD,
  AUTO_LAYOUT_X_STEP,
  AUTO_LAYOUT_Y_PAD,
  AUTO_LAYOUT_Y_STEP,
  configuredTriggerDefinitions,
  deriveCronExpression,
  deserializeDefinition,
  newDraftCanvasGraph,
  NEW_DRAFT_TRIGGER_NODE_ID,
  parseCronExpression,
  serializeGraph,
} from "~/components/workflow/canvas-serialize";

type AnyRecord = Record<string, unknown>;

function nodesOf(definition: AnyRecord): AnyRecord[] {
  return definition.nodes as AnyRecord[];
}

function nodeById(definition: AnyRecord, id: string): AnyRecord {
  const node = nodesOf(definition).find((n) => n.id === id);
  expect(node, `node ${id}`).toBeDefined();
  return node!;
}

const sampleGraph: CanvasGraph = {
  triggers: [
    {
      id: "t1",
      x: 20_100,
      y: 19_900,
      configured: true,
      definitions: [
        {
          id: "t1-def",
          triggerAddKind: "schedule",
          scheduleTimeLocal: "08:30",
          scheduleRepeat: "weekly",
          scheduleWeekdays: [1, 3, 5],
        },
      ],
    },
  ],
  agents: [
    { id: "a1", x: 20_420, y: 19_900, assigned: true, agentId: "agent-uuid-1", libraryName: "Analyst" },
    { id: "a2", x: 20_740, y: 20_080, assigned: false },
  ],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" },
    { id: "e2", fromKind: "agent", fromId: "a1", toKind: "agent", toId: "a2" },
  ],
};

describe("serializeGraph", () => {
  it("emits backend-schema nodes with edges, agent ids, and _layout", () => {
    const definition = serializeGraph(sampleGraph, { name: "Pipeline" });

    const trigger = nodeById(definition, "t1");
    expect(trigger.type).toBe("trigger");
    expect(trigger.trigger_types).toEqual(["cron"]);
    expect(trigger.cron_expression).toBe("30 8 * * 1,3,5");
    expect(trigger.edges).toEqual([{ to: "a1" }]);

    const a1 = nodeById(definition, "a1");
    expect(a1).toMatchObject({ type: "agent", agent_id: "agent-uuid-1", edges: [{ to: "a2" }] });
    const a2 = nodeById(definition, "a2");
    expect(a2).toMatchObject({ type: "agent", agent_id: null, edges: [] });

    expect(definition._layout).toEqual({
      t1: { x: 20_100, y: 19_900 },
      a1: { x: 20_420, y: 19_900 },
      a2: { x: 20_740, y: 20_080 },
    });
    // `name` is stored on the draft version, never inside the definition.
    expect("name" in definition).toBe(false);
  });

  it("serializes human nodes as checkpoint with an optional prompt", () => {
    const definition = serializeGraph({
      triggers: [{ id: "t1", x: 0, y: 0, definitions: [{ id: "d", triggerAddKind: "api" }] }],
      agents: [],
      humans: [
        { id: "h1", x: 100, y: 200, prompt: "Check the totals before approving." },
        { id: "h2", x: 300, y: 200, prompt: "   " },
      ],
      edges: [{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "human", toId: "h1" }],
    });
    expect(nodeById(definition, "h1")).toEqual({
      id: "h1",
      type: "checkpoint",
      prompt: "Check the totals before approving.",
      edges: [],
    });
    expect(nodeById(definition, "h2")).toEqual({ id: "h2", type: "checkpoint", edges: [] });
    expect(nodeById(definition, "t1").edges).toEqual([{ to: "h1" }]);
    expect((definition._layout as AnyRecord).h1).toEqual({ x: 100, y: 200 });
  });

  it("drops legacy 'api' kind and unconfigured definitions to an empty trigger_types list", () => {
    const definition = serializeGraph({
      triggers: [
        { id: "api-t", x: 0, y: 0, definitions: [{ id: "d", triggerAddKind: "api" }] },
        { id: "bare-t", x: 0, y: 0, definitions: [{ id: "d2" }] },
      ],
      agents: [],
      edges: [],
    });
    expect(nodeById(definition, "api-t")).toMatchObject({ trigger_types: [] });
    expect(nodeById(definition, "api-t")).not.toHaveProperty("cron_expression");
    expect(nodeById(definition, "bare-t")).toMatchObject({ trigger_types: [] });
  });

  it.each(["file_upload", "manual", "webhook"] as const)(
    "round-trips a config-free %s trigger",
    (kind) => {
      const definition = serializeGraph({
        triggers: [{ id: "k-t", x: 0, y: 0, definitions: [{ id: "d", triggerAddKind: kind }] }],
        agents: [],
        edges: [],
      });
      expect(nodeById(definition, "k-t")).toMatchObject({ type: "trigger", trigger_types: [kind] });
      expect(nodeById(definition, "k-t")).not.toHaveProperty("cron_expression");
      expect(nodeById(definition, "k-t")).not.toHaveProperty("config");
      const { graph } = deserializeDefinition(definition);
      expect(graph.triggers[0].definitions[0].triggerAddKind).toBe(kind);
    },
  );

  it("round-trips a download file node with its instructions", () => {
    const definition = serializeGraph({
      triggers: [],
      agents: [],
      fileUploads: [{ id: "dl", x: 0, y: 0, prompt: "Save the filled form", download: true }],
      edges: [],
    });
    expect(nodeById(definition, "dl")).toMatchObject({ type: "file_download", prompt: "Save the filled form" });
    const { graph } = deserializeDefinition(definition);
    expect(graph.fileUploads).toEqual([{ id: "dl", x: 0, y: 0, prompt: "Save the filled form", download: true }]);
  });

  it("round-trips preset file nodes with their source and destination", () => {
    const fileUploads: CanvasFileUpload[] = [
      { id: "up", x: 0, y: 0, preset: true, source: { kind: "cloud", connectionId: "c1", fileId: "f/a.pdf", location: "Drive / a.pdf" } },
      { id: "dl", x: 0, y: 0, download: true, preset: true, destination: { kind: "dataroom", folderId: null, location: "My folder" } },
      { id: "empty", x: 0, y: 0, preset: true },
    ];
    const definition = serializeGraph({ triggers: [], agents: [], fileUploads, edges: [] });
    expect(nodeById(definition, "up")).toMatchObject({
      type: "file_upload",
      preset: true,
      source: { kind: "cloud", connection_id: "c1", file_id: "f/a.pdf", location: "Drive / a.pdf" },
    });
    expect(nodeById(definition, "dl")).toMatchObject({
      type: "file_download",
      preset: true,
      destination: { kind: "dataroom", folder_id: null, location: "My folder" },
    });
    expect(deserializeDefinition(definition).graph.fileUploads).toEqual(fileUploads);
  });

  it("emits an event trigger with provider/event config", () => {
    const definition = serializeGraph({
      triggers: [
        {
          id: "ev-t",
          x: 0,
          y: 0,
          definitions: [
            {
              id: "d",
              triggerAddKind: "event",
              eventProvider: "github",
              eventName: "pull_request_opened",
              eventRepoFilter: "acme/app",
            },
          ],
        },
      ],
      agents: [],
      edges: [],
    });
    expect(nodeById(definition, "ev-t")).toMatchObject({
      type: "trigger",
      trigger_types: ["event"],
      config: {
        provider: "github",
        event: "pull_request_opened",
        filters: { "repo.full_name": "acme/app" },
      },
    });
    const { graph } = deserializeDefinition(definition);
    expect(graph.triggers[0].definitions[0]).toMatchObject({
      triggerAddKind: "event",
      eventProvider: "github",
      eventName: "pull_request_opened",
      eventRepoFilter: "acme/app",
    });
  });

  it("emits multiple trigger_types when a trigger node has more than one configured kind", () => {
    const definition = serializeGraph({
      triggers: [
        {
          id: "multi-t",
          x: 0,
          y: 0,
          definitions: [
            { id: "d1", triggerAddKind: "webhook" },
            { id: "d2", triggerAddKind: "schedule", scheduleTimeLocal: "09:00", scheduleRepeat: "weekly" },
          ],
        },
      ],
      agents: [],
      edges: [],
    });
    expect(nodeById(definition, "multi-t")).toMatchObject({
      trigger_types: ["webhook", "cron"],
      cron_expression: "0 9 * * *",
    });

    const { graph } = deserializeDefinition(definition);
    const kinds = graph.triggers[0].definitions.map((d) => d.triggerAddKind);
    expect(kinds).toEqual(["webhook", "schedule"]);
    expect(graph.triggers[0].definitions[1].cronExpression).toBe("0 9 * * *");

    // Stable on re-serialize.
    expect(nodeById(serializeGraph(graph), "multi-t")).toMatchObject({
      trigger_types: ["webhook", "cron"],
    });
  });
});

describe("round-trip", () => {
  it("preserves node ids, edges, layout, and agentId", () => {
    const definition = serializeGraph(sampleGraph);
    const { graph } = deserializeDefinition(definition, {
      agentLabels: { "agent-uuid-1": "Analyst" },
    });

    expect(graph.triggers.map((t) => t.id)).toEqual(["t1"]);
    expect(graph.agents.map((a) => a.id)).toEqual(["a1", "a2"]);
    expect(graph.edges.map((e) => [e.fromId, e.toId])).toEqual([
      ["t1", "a1"],
      ["a1", "a2"],
    ]);
    expect(graph.edges.map((e) => [e.fromKind, e.toKind])).toEqual([
      ["trigger", "agent"],
      ["agent", "agent"],
    ]);

    const t1 = graph.triggers[0];
    expect([t1.x, t1.y]).toEqual([20_100, 19_900]);
    expect(t1.definitions[0]).toMatchObject({
      triggerAddKind: "schedule",
      scheduleTimeLocal: "08:30",
      scheduleRepeat: "weekly",
      scheduleWeekdays: [1, 3, 5],
    });

    const a1 = graph.agents[0];
    expect(a1).toMatchObject({ assigned: true, agentId: "agent-uuid-1", libraryName: "Analyst", x: 20_420 });
    const a2 = graph.agents[1];
    expect(a2.assigned).toBe(false);
    expect(a2.agentId).toBeUndefined();

    // Second serialize is stable.
    expect(serializeGraph(graph)).toEqual(definition);
  });

  it("round-trips a webhook trigger (legacy singular trigger_type ⇄ trigger_types, input_schema preserved as passthrough)", () => {
    // Legacy single-kind shape from before multi-kind trigger support — reading
    // it upgrades to `trigger_types` on the next save (a one-way migration).
    const definition = {
      nodes: [
        {
          id: "t1",
          type: "trigger",
          trigger_type: "webhook",
          input_schema: { type: "object", required: ["ref"] },
          edges: [{ to: "a1" }],
        },
        { id: "a1", type: "agent", agent_id: "agent-uuid-1", edges: [] },
      ],
      _layout: { t1: { x: 100, y: 100 }, a1: { x: 420, y: 100 } },
    };

    const { graph, passthrough } = deserializeDefinition(definition);
    expect(graph.triggers[0].definitions[0].triggerAddKind).toBe("webhook");
    expect(graph.triggers[0].definitions[0].cronExpression).toBeUndefined();

    const reserialized = serializeGraph(graph, { passthrough });
    expect(nodeById(reserialized, "t1")).toMatchObject({
      trigger_types: ["webhook"],
      input_schema: { type: "object", required: ["ref"] },
    });
    expect(nodeById(reserialized, "t1")).not.toHaveProperty("cron_expression");
    expect(nodeById(reserialized, "t1")).not.toHaveProperty("trigger_type");
  });

  it("round-trips checkpoint nodes and their edges", () => {
    const definition = {
      nodes: [
        { id: "t1", type: "trigger", trigger_types: ["webhook"], edges: [{ to: "a1" }] },
        { id: "a1", type: "agent", agent_id: "agent-uuid-1", edges: [{ to: "h1" }] },
        { id: "a2", type: "agent", agent_id: null, edges: [] },
        // Serializer emits triggers, then agents, then humans — keep that order for the stability check.
        { id: "h1", type: "checkpoint", prompt: "Review the draft.", edges: [{ to: "a2" }] },
      ],
      _layout: {
        t1: { x: 100, y: 200 },
        a1: { x: 420, y: 200 },
        h1: { x: 740, y: 200 },
        a2: { x: 1060, y: 200 },
      },
    };
    const { graph, passthrough } = deserializeDefinition(definition);

    // checkpoint is drawable now — not skipped into passthrough.
    expect(passthrough.nodes).toEqual([]);
    expect(graph.humans).toEqual([{ id: "h1", x: 740, y: 200, prompt: "Review the draft." }]);
    expect(graph.edges.map((e) => [e.fromKind, e.fromId, e.toKind, e.toId])).toEqual([
      ["trigger", "t1", "agent", "a1"],
      ["agent", "a1", "human", "h1"],
      ["human", "h1", "agent", "a2"],
    ]);

    // Second serialize is stable.
    expect(serializeGraph(graph, { passthrough })).toEqual(definition);
  });

  it("collapses legacy parallel_gate/sync_gate nodes into edge semantics on load", () => {
    const definition = {
      nodes: [
        { id: "t1", type: "trigger", trigger_type: "api", edges: [{ to: "p1" }] },
        { id: "a1", type: "agent", agent_id: "agent-a", edges: [{ to: "s1" }] },
        { id: "a2", type: "agent", agent_id: "agent-b", edges: [{ to: "s1" }] },
        { id: "a3", type: "agent", agent_id: null, edges: [] },
        {
          id: "p1",
          type: "parallel_gate",
          on_failure: "continue",
          edges: [{ to: "a1" }, { to: "a2" }],
        },
        {
          id: "s1",
          type: "sync_gate",
          merge_strategy: "json_object",
          edges: [{ to: "a3" }],
        },
      ],
      _layout: {
        t1: { x: 100, y: 200 },
        p1: { x: 350, y: 200 },
        a1: { x: 600, y: 100 },
        a2: { x: 600, y: 300 },
        s1: { x: 850, y: 200 },
        a3: { x: 1100, y: 200 },
      },
    };
    // The load reports the collapse as a warning; capture it rather than print it.
    // Restored even if the load throws, so console.warn stays real for later tests.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let loaded: ReturnType<typeof deserializeDefinition>;
    let warnings: unknown[][];
    try {
      loaded = deserializeDefinition(definition);
      warnings = [...warn.mock.calls];
    } finally {
      warn.mockRestore();
    }
    const { graph, passthrough } = loaded;
    expect(warnings).toEqual([["[workflow-canvas] collapsing legacy gate nodes into edge semantics: p1, s1"]]);
    expect(passthrough.nodes).toEqual([]);

    // Gate nodes are gone; their semantics move onto regular nodes.
    expect(graph.edges.map((e) => [e.fromKind, e.fromId, e.toKind, e.toId])).toEqual([
      ["trigger", "t1", "agent", "a1"],
      ["trigger", "t1", "agent", "a2"],
      ["agent", "a1", "agent", "a3"],
      ["agent", "a2", "agent", "a3"],
    ]);
    // parallel_gate on_failure lands on the fanning source (t1).
    expect(graph.triggers[0]).toMatchObject({ id: "t1", onFailure: "continue" });
    // sync_gate merge_strategy lands on the join target (a3).
    expect(graph.agents.find((a) => a.id === "a3")).toMatchObject({ mergeStrategy: "json_object" });

    // Re-serialize emits pure edge semantics — no gate node types survive.
    const out = serializeGraph(graph, { passthrough });
    expect(nodesOf(out).map((n) => n.type)).toEqual(["trigger", "agent", "agent", "agent"]);
    expect(nodeById(out, "t1")).toMatchObject({
      on_failure: "continue",
      edges: [{ to: "a1" }, { to: "a2" }],
    });
    expect(nodeById(out, "a1")).toMatchObject({ edges: [{ to: "a3" }] });
    expect(nodeById(out, "a2")).toMatchObject({ edges: [{ to: "a3" }] });
    expect(nodeById(out, "a3")).toMatchObject({ merge_strategy: "json_object", edges: [] });
    expect(out._layout).toEqual({
      t1: { x: 100, y: 200 },
      a1: { x: 600, y: 100 },
      a2: { x: 600, y: 300 },
      a3: { x: 1100, y: 200 },
    });
  });
});

describe("cron", () => {
  it("derives weekly and monthly 5-field expressions", () => {
    expect(
      deriveCronExpression({ id: "d", scheduleTimeLocal: "08:30", scheduleRepeat: "weekly", scheduleWeekdays: [5, 1, 3] }),
    ).toBe("30 8 * * 1,3,5");
    expect(
      deriveCronExpression({ id: "d", scheduleTimeLocal: "07:05", scheduleRepeat: "monthly", scheduleDayOfMonth: 15 }),
    ).toBe("5 7 15 * *");
    // Defaults: 09:00, weekly, every day.
    expect(deriveCronExpression({ id: "d" })).toBe("0 9 * * *");
  });

  it("parses its own output back into schedule fields", () => {
    expect(parseCronExpression("30 8 * * 1,3,5")).toEqual({
      scheduleTimeLocal: "08:30",
      scheduleRepeat: "weekly",
      scheduleWeekdays: [1, 3, 5],
    });
    expect(parseCronExpression("5 7 15 * *")).toEqual({
      scheduleTimeLocal: "07:05",
      scheduleRepeat: "monthly",
      scheduleDayOfMonth: 15,
    });
    expect(parseCronExpression("0 9 * * *")).toEqual({
      scheduleTimeLocal: "09:00",
      scheduleRepeat: "weekly",
    });
    expect(parseCronExpression("*/15 * * * *")).toBeNull();
    expect(parseCronExpression("not a cron")).toBeNull();
  });

  it("re-emits an unparseable cron expression unchanged", () => {
    const definition = {
      nodes: [
        { id: "t1", type: "trigger", trigger_type: "cron", cron_expression: "*/15 2 * * *", edges: [] },
      ],
    };
    const { graph, passthrough } = deserializeDefinition(definition);
    expect(graph.triggers[0].definitions[0].cronExpression).toBe("*/15 2 * * *");
    const out = deserializeDefinition(serializeGraph(graph, { passthrough }));
    expect(out.graph.triggers[0].definitions[0].cronExpression).toBe("*/15 2 * * *");
  });
});

describe("passthrough preservation", () => {
  const advancedDefinition = {
    version: 2, // unknown root key
    nodes: [
      {
        id: "t1",
        type: "trigger",
        trigger_type: "api",
        edges: [{ to: "a1" }],
      },
      {
        id: "a1",
        type: "agent",
        agent_id: "agent-uuid-1",
        prompt_override: "Be terse.",
        timeout_seconds: 120,
        on_error_edge: { to: "a2" },
        edges: [
          { to: "loop_1", output_format: "Classify as approved or rejected" },
          { to: "a2", output_format: "Summarize" },
        ],
      },
      {
        id: "loop_1",
        type: "loop",
        items_path: "$.items",
        edges: [{ to: "a2" }],
      },
      { id: "a2", type: "agent", agent_id: null, edges: [] },
    ],
    _layout: {
      t1: { x: 100, y: 200 },
      a1: { x: 420, y: 200 },
      a2: { x: 740, y: 200 },
      loop_1: { x: 740, y: 380 },
    },
  };

  it("skips unknown node types on the canvas but re-emits them unchanged", () => {
    const { graph, passthrough } = deserializeDefinition(advancedDefinition);

    // loop_1 is not drawable: skipped from the graph, kept in passthrough.
    expect(graph.triggers.map((t) => t.id)).toEqual(["t1"]);
    expect(graph.agents.map((a) => a.id)).toEqual(["a1", "a2"]);
    expect(passthrough.nodes).toEqual([advancedDefinition.nodes[2]]);

    // The drawable edge a1→a2 is on the canvas; a1→loop_1 is hidden passthrough.
    expect(graph.edges.map((e) => [e.fromId, e.toId])).toEqual([
      ["t1", "a1"],
      ["a1", "a2"],
    ]);

    const out = serializeGraph(graph, { passthrough }) as AnyRecord;

    // Unknown root key + loop node + loop layout survive.
    expect(out.version).toBe(2);
    expect(nodeById(out, "loop_1")).toEqual(advancedDefinition.nodes[2]);
    expect((out._layout as AnyRecord).loop_1).toEqual({ x: 740, y: 380 });

    // Agent-node attrs the canvas cannot edit survive.
    expect(nodeById(out, "a1")).toMatchObject({
      agent_id: "agent-uuid-1",
      prompt_override: "Be terse.",
      timeout_seconds: 120,
      on_error_edge: { to: "a2" },
    });

    // Edge extras survive: canvas edge keeps output_format, hidden edge re-emitted verbatim.
    const a1Edges = nodeById(out, "a1").edges as AnyRecord[];
    expect(a1Edges).toContainEqual({ to: "a2", output_format: "Summarize" });
    expect(a1Edges).toContainEqual({ to: "loop_1", output_format: "Classify as approved or rejected" });
  });

  it("drops a hidden edge's canvas twin when the user deletes the drawable edge", () => {
    const { graph, passthrough } = deserializeDefinition(advancedDefinition);
    const pruned: CanvasGraph = { ...graph, edges: graph.edges.filter((e) => e.toId !== "a2") };
    const out = serializeGraph(pruned, { passthrough }) as AnyRecord;
    const a1Edges = nodeById(out, "a1").edges as AnyRecord[];
    expect(a1Edges).toEqual([{ to: "loop_1", output_format: "Classify as approved or rejected" }]);
  });
});

describe("condition node", () => {
  it("round-trips agent, instruction and route labels", () => {
    const definition = {
      nodes: [
        { id: "t1", type: "trigger", trigger_types: ["manual"], edges: [{ to: "c1" }] },
        {
          id: "c1",
          type: "condition",
          agent_id: "agent-uuid-1",
          input: "Route by document kind",
          edges: [
            { to: "a2", label: "purchase order" },
            { to: "a3", label: "invoice" },
          ],
        },
        { id: "a2", type: "agent", agent_id: "agent-uuid-2", edges: [] },
        { id: "a3", type: "agent", agent_id: "agent-uuid-3", edges: [] },
      ],
    };
    const { graph, passthrough } = deserializeDefinition(definition);
    expect(graph.agents.find((a) => a.id === "c1")).toMatchObject({ condition: true, agentId: "agent-uuid-1" });

    const out = serializeGraph(graph, { passthrough }) as AnyRecord;
    expect(nodeById(out, "c1")).toEqual(definition.nodes[1]);
    expect(nodeById(out, "t1").edges).toEqual([{ to: "c1" }]);
  });
});

describe("agent node overrides (prompt_override / output_format)", () => {
  it("emits trimmed overrides when set and omits them when blank", () => {
    const definition = serializeGraph({
      triggers: [],
      agents: [
        {
          id: "a1",
          x: 0,
          y: 0,
          assigned: true,
          agentId: "agent-uuid-1",
          promptOverride: "  Be terse. ",
          outputFormat: "3 bullet points, markdown",
        },
        { id: "a2", x: 10, y: 10, assigned: false, promptOverride: "   ", outputFormat: "" },
      ],
      edges: [],
    });
    expect(nodeById(definition, "a1")).toMatchObject({
      prompt_override: "Be terse.",
      output_format: "3 bullet points, markdown",
    });
    expect(nodeById(definition, "a2")).not.toHaveProperty("prompt_override");
    expect(nodeById(definition, "a2")).not.toHaveProperty("output_format");
  });

  it("round-trips variables and required_info", () => {
    const definition = {
      nodes: [
        {
          id: "a1",
          type: "agent",
          agent_id: "tool-agent-uuid",
          variables: ["Promo code", "Send date"],
          required_info: ["Tax code"],
          edges: [],
        },
      ],
      _layout: { a1: { x: 100, y: 200 } },
    };
    const { graph, passthrough } = deserializeDefinition(definition);
    expect(graph.agents[0]).toMatchObject({
      variables: ["Promo code", "Send date"],
      requiredInfo: ["Tax code"],
    });
    expect(serializeGraph(graph, { passthrough })).toEqual(definition);
  });

  it("round-trips enabled_tool_ids and omits it when empty", () => {
    const definition = {
      nodes: [
        {
          id: "a1",
          type: "agent",
          agent_id: "tool-agent-uuid",
          enabled_tool_ids: ["github.create_issue", "slack.send_message"],
          edges: [],
        },
      ],
      _layout: { a1: { x: 100, y: 200 } },
    };
    const { graph, passthrough } = deserializeDefinition(definition);
    expect(graph.agents[0]).toMatchObject({
      enabledToolIds: ["github.create_issue", "slack.send_message"],
    });
    expect(passthrough.nodeAttrs.a1).toBeUndefined();
    expect(serializeGraph(graph, { passthrough })).toEqual(definition);

    const allOff: CanvasGraph = {
      ...graph,
      agents: graph.agents.map((a) => ({ ...a, enabledToolIds: [] })),
    };
    expect(nodeById(serializeGraph(allOff, { passthrough }), "a1")).not.toHaveProperty(
      "enabled_tool_ids",
    );
  });

  it("round-trips both overrides through deserialize", () => {
    const definition = {
      nodes: [
        {
          id: "a1",
          type: "agent",
          agent_id: "agent-uuid-1",
          prompt_override: "Be terse.",
          output_format: "JSON only",
          edges: [],
        },
      ],
      _layout: { a1: { x: 100, y: 200 } },
    };
    const { graph, passthrough } = deserializeDefinition(definition);
    expect(graph.agents[0]).toMatchObject({ promptOverride: "Be terse.", outputFormat: "JSON only" });
    // Owned keys — not duplicated into passthrough attrs.
    expect(passthrough.nodeAttrs.a1).toBeUndefined();
    expect(serializeGraph(graph, { passthrough })).toEqual(definition);
  });

  it("round-trips agent input and omits it when blank", () => {
    const definition = serializeGraph({
      triggers: [],
      agents: [
        {
          id: "a1",
          x: 0,
          y: 0,
          assigned: true,
          agentId: "agent-uuid-1",
          input: "  Summarize: {{upstream}}  ",
        },
        { id: "a2", x: 10, y: 10, assigned: false, input: "   " },
      ],
      edges: [],
    });
    expect(nodeById(definition, "a1")).toMatchObject({
      input: "Summarize: {{upstream}}",
    });
    expect(nodeById(definition, "a2")).not.toHaveProperty("input");

    const withInput = {
      nodes: [
        {
          id: "a1",
          type: "agent",
          agent_id: "agent-uuid-1",
          input: "Use {{run_input}} with {{upstream}}",
          edges: [],
        },
      ],
      _layout: { a1: { x: 100, y: 200 } },
    };
    const { graph, passthrough } = deserializeDefinition(withInput);
    expect(graph.agents[0]).toMatchObject({
      input: "Use {{run_input}} with {{upstream}}",
    });
    expect(passthrough.nodeAttrs.a1).toBeUndefined();
    expect(serializeGraph(graph, { passthrough })).toEqual(withInput);
  });

  it("clearing an override removes its key from the serialized node", () => {
    const definition = {
      nodes: [
        {
          id: "a1",
          type: "agent",
          agent_id: "agent-uuid-1",
          prompt_override: "Be terse.",
          output_format: "JSON only",
          edges: [],
        },
      ],
      _layout: { a1: { x: 100, y: 200 } },
    };
    const { graph, passthrough } = deserializeDefinition(definition);
    const cleared: CanvasGraph = {
      ...graph,
      agents: graph.agents.map((a) => ({ ...a, promptOverride: "", outputFormat: undefined })),
    };
    const out = serializeGraph(cleared, { passthrough });
    expect(nodeById(out, "a1")).not.toHaveProperty("prompt_override");
    expect(nodeById(out, "a1")).not.toHaveProperty("output_format");
  });
});

describe("legacy extra_tool_ids stripping", () => {
  it("round-trips a definition containing extra_tool_ids WITHOUT it, keeping other attrs", () => {
    const definition = {
      nodes: [
        {
          id: "a1",
          type: "agent",
          agent_id: "agent-uuid-1",
          extra_tool_ids: ["slack_send_message", "gmail_create_draft"],
          timeout_seconds: 60,
          edges: [],
        },
      ],
      _layout: { a1: { x: 100, y: 200 } },
    };
    const { graph, passthrough } = deserializeDefinition(definition);
    // Not preserved as a passthrough attr…
    expect(passthrough.nodeAttrs.a1).toEqual({ timeout_seconds: 60 });
    const out = serializeGraph(graph, { passthrough });
    // …and absent from the re-serialized node (backend 422s on it).
    expect(nodeById(out, "a1")).not.toHaveProperty("extra_tool_ids");
    expect(nodeById(out, "a1")).toMatchObject({ agent_id: "agent-uuid-1", timeout_seconds: 60 });
  });
});

describe("auto-layout", () => {
  it("BFS-places nodes missing a _layout entry left-to-right by depth", () => {
    const definition = {
      nodes: [
        { id: "t1", type: "trigger", trigger_type: "api", edges: [{ to: "a1" }, { to: "a2" }] },
        { id: "a1", type: "agent", agent_id: null, edges: [{ to: "a3" }] },
        { id: "a2", type: "agent", agent_id: null, edges: [] },
        { id: "a3", type: "agent", agent_id: null, edges: [] },
      ],
    };
    const { graph } = deserializeDefinition(definition);
    const pos = new Map<string, { x: number; y: number }>();
    for (const t of graph.triggers) pos.set(t.id, { x: t.x, y: t.y });
    for (const a of graph.agents) pos.set(a.id, { x: a.x, y: a.y });

    const x = (depth: number) => AUTO_LAYOUT_ORIGIN.x + depth * AUTO_LAYOUT_X_STEP + AUTO_LAYOUT_X_PAD;
    const y = (row: number) => AUTO_LAYOUT_ORIGIN.y + row * AUTO_LAYOUT_Y_STEP + AUTO_LAYOUT_Y_PAD;

    expect(pos.get("t1")).toEqual({ x: x(0), y: y(0) });
    expect(pos.get("a1")).toEqual({ x: x(1), y: y(0) });
    expect(pos.get("a2")).toEqual({ x: x(1), y: y(1) });
    expect(pos.get("a3")).toEqual({ x: x(2), y: y(0) });
  });
});

describe("newDraftCanvasGraph", () => {
  it("opens a brand-new draft on exactly one unconfigured trigger node", () => {
    const graph = newDraftCanvasGraph();
    expect(graph.agents).toEqual([]);
    expect(graph.humans).toEqual([]);
    expect(graph.fileUploads).toEqual([]);
    expect(graph.edges).toEqual([]);
    expect(graph.triggers).toHaveLength(1);
    const [trigger] = graph.triggers;
    expect(trigger.id).toBe(NEW_DRAFT_TRIGGER_NODE_ID);
    expect(trigger.configured).toBe(false);
    // One definition, no kind — the inspector shows the kind picker, and the
    // publish/preflight gates still see an unfinished trigger.
    expect(trigger.definitions).toHaveLength(1);
    expect(trigger.definitions[0].triggerAddKind).toBeUndefined();
    expect(configuredTriggerDefinitions(trigger)).toEqual([]);
  });

  it("returns a fresh graph each call so two editors never share node objects", () => {
    const a = newDraftCanvasGraph();
    const b = newDraftCanvasGraph();
    expect(a).toEqual(b);
    expect(a.triggers[0]).not.toBe(b.triggers[0]);
  });

  it("serializes to a trigger node with no trigger_types (what the backend rejects on publish)", () => {
    const definition = serializeGraph(newDraftCanvasGraph()) as AnyRecord;
    const node = nodeById(definition, NEW_DRAFT_TRIGGER_NODE_ID);
    expect(node.type).toBe("trigger");
    expect(node.trigger_types).toEqual([]);
    expect(node.edges).toEqual([]);
  });

  it("round-trips through a saved definition, keeping the node and its position", () => {
    const definition = serializeGraph(newDraftCanvasGraph());
    const { graph } = deserializeDefinition(definition);
    expect(graph.triggers).toHaveLength(1);
    expect([graph.triggers[0].x, graph.triggers[0].y]).toEqual([
      AUTO_LAYOUT_ORIGIN.x,
      AUTO_LAYOUT_ORIGIN.y,
    ]);
    expect(graph.triggers[0].definitions[0].triggerAddKind).toBeUndefined();
  });
});
