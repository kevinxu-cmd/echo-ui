import { describe, expect, it } from "vitest";

import {
  decidedByLabel,
  formatCost,
  formatDurationMs,
  isTerminalRunStatus,
  nodeSummaryLine,
  parseApprovalDecision,
  parseDefinitionNodes,
  parseLoopItemCount,
  redactApprovalEnvelope,
  runNumberLabel,
  stepDisplayName,
  stepForNode,
  type DefinitionNode,
} from "~/lib/workflow-view";

function node(overrides: Partial<DefinitionNode> & Pick<DefinitionNode, "id" | "type">): DefinitionNode {
  return { edges: [], on_error_edge: null, ...overrides };
}

describe("parseDefinitionNodes", () => {
  it("parses well-formed nodes with edges and error edge", () => {
    const nodes = parseDefinitionNodes({
      nodes: [
        { id: "trigger_1", type: "trigger", trigger_types: ["webhook"], edges: [{ to: "agent_1" }] },
        {
          id: "agent_1",
          type: "agent",
          agent_id: "3f2a09c1-aaaa-bbbb-cccc-dddddddddddd",
          prompt_override: "Be terse.",
          on_error_edge: { to: "agent_err" },
          edges: [
            { to: "cond_1", output_format: "Classify as approved or rejected" },
          ],
        },
        {
          id: "cond_1",
          type: "condition",
          agent_id: "3f2a09c1-aaaa-bbbb-cccc-dddddddddddd",
          edges: [
            { to: "agent_2", label: "approved" },
            { to: "agent_3", label: "rejected" },
          ],
        },
      ],
    });
    expect(nodes).toHaveLength(3);
    expect(nodes[0]).toMatchObject({ id: "trigger_1", type: "trigger", trigger_types: ["webhook"] });
    expect(nodes[0].edges).toEqual([{ to: "agent_1", label: null, output_format: null }]);
    expect(nodes[1].on_error_edge).toEqual({ to: "agent_err" });
    expect(nodes[1].prompt_override).toBe("Be terse.");
    expect(nodes[2].prompt_override).toBeUndefined();
    expect(nodes[1].edges[0].output_format).toBe("Classify as approved or rejected");
    expect(nodes[2].edges.map((e) => e.label)).toEqual(["approved", "rejected"]);
  });

  it("tolerates malformed definitions", () => {
    expect(parseDefinitionNodes(null)).toEqual([]);
    expect(parseDefinitionNodes(undefined)).toEqual([]);
    expect(parseDefinitionNodes({})).toEqual([]);
    expect(parseDefinitionNodes({ nodes: "nope" })).toEqual([]);
    expect(
      parseDefinitionNodes({
        nodes: [null, 42, { type: "agent" }, { id: "ok", type: "agent", edges: [{ nope: 1 }, null] }],
      }),
    ).toEqual([
      {
        id: "ok",
        type: "agent",
        trigger_types: undefined,
        cron_expression: undefined,
        agent_id: undefined,
        items_path: undefined,
        merge_strategy: undefined,
        workflow_id: undefined,
        edges: [],
        on_error_edge: null,
      },
    ]);
  });
});

describe("nodeSummaryLine", () => {
  it.each([
    [node({ id: "t", type: "trigger", trigger_types: ["webhook", "cron"], cron_expression: "0 0 * * *" }), "webhook trigger + cron · 0 0 * * *"],
    [node({ id: "a", type: "agent", agent_id: "3f2a09c1-aaaa-bbbb-cccc-dddddddddddd" }), "agent 3f2a09c1…"],
    [node({ id: "c", type: "condition", edges: [{ to: "x", label: "a" }, { to: "y", label: "b" }] }), "2 routes"],
    [node({ id: "c", type: "condition", edges: [{ to: "x", label: "a" }] }), "1 route"],
    [node({ id: "h", type: "checkpoint", prompt: "Check the totals" }), "Check the totals"],
    [node({ id: "h", type: "checkpoint" }), "awaits approval"],
    [node({ id: "u", type: "mystery" }), "mystery"],
  ])("summarizes %#", (n, expected) => {
    expect(nodeSummaryLine(n)).toBe(expected);
  });
});

describe("runNumberLabel", () => {
  it("names a run by number, falling back to a plain Run rather than claiming Run 0", () => {
    expect(runNumberLabel(128)).toBe("Run 128");
    expect(runNumberLabel(0)).toBe("Run");
    expect(runNumberLabel(null)).toBe("Run");
  });
});

describe("stepDisplayName", () => {
  it("uses the node name, then the agent name, then the node type, never the id", () => {
    expect(stepDisplayName({ nodeType: "agent", agentName: "Triage" }, "Classify")).toBe("Classify");
    expect(stepDisplayName({ nodeType: "agent", agentName: "Triage" })).toBe("Triage");
    expect(stepDisplayName({ nodeType: "checkpoint", agentName: null })).toBe("Checkpoint");
    expect(stepDisplayName({ nodeType: "mystery", agentName: null })).toBe("Step");
  });
});

describe("isTerminalRunStatus", () => {
  it("treats only succeeded/failed/cancelled as terminal, so a waiting run keeps polling", () => {
    expect(["succeeded", "failed", "cancelled"].every((s) => isTerminalRunStatus(s as never))).toBe(true);
    expect(["pending", "running", "waiting"].some((s) => isTerminalRunStatus(s as never))).toBe(false);
  });
});

describe("formatDurationMs", () => {
  it.each([
    [null, "-"],
    [-1, "-"],
    [0, "0ms"],
    [450, "450ms"],
    [12400, "12.4s"],
    [125_000, "2m 5s"],
    [3_661_000, "1h 1m"],
    [688_675_700, "7d 23h"],
    [59_960, "1m"],
    [3_599_600, "1h"],
    [86_370_000, "1d"],
  ])("formats %s as %s", (ms, expected) => {
    expect(formatDurationMs(ms)).toBe(expected);
  });
});

describe("formatCost", () => {
  it("keeps precision on sub-dollar costs", () => {
    expect(formatCost(null)).toBe("-");
    expect(formatCost(0)).toBe("$0.00");
    expect(formatCost(0.0142)).toBe("$0.0142");
    expect(formatCost(1.2)).toBe("$1.20");
  });
});

describe("stepForNode", () => {
  it("returns the last attempt for a node, or null when it never ran", () => {
    const steps = [
      { nodeId: "trigger_1", status: "succeeded" as const, attempt: 1 },
      { nodeId: "agent_1", status: "failed" as const, attempt: 1 },
      { nodeId: "agent_1", status: "succeeded" as const, attempt: 2 },
    ];
    expect(stepForNode(steps, "agent_1")).toMatchObject({ status: "succeeded", attempt: 2 });
    expect(stepForNode(steps, "agent_2")).toBeNull();
  });
});

describe("parseLoopItemCount", () => {
  it("counts a JSON array and is null for anything else", () => {
    expect(parseLoopItemCount('["a","b","c"]')).toBe(3);
    expect(parseLoopItemCount("[]")).toBe(0);
    for (const raw of ['{"a":1}', "plain text", "", null]) expect(parseLoopItemCount(raw)).toBeNull();
  });
});

describe("parseApprovalDecision", () => {
  it.each([
    ['{"decision":"approved","comment":"lgtm"}', { decision: "approved", comment: "lgtm", decidedBy: null }],
    ['{"decision":"rejected","comment":""}', { decision: "rejected", comment: null, decidedBy: null }],
    ['{"decision":"approved","comment":"ship it","decided_by":"user-7","upstream_input":"x"}', { decision: "approved", comment: "ship it", decidedBy: "user-7" }],
    ['{"decision":"approved","decided_by":42}', { decision: "approved", comment: null, decidedBy: null }],
    ['{"decision":"maybe"}', null],
    ['{"comment":"no decision"}', null],
    ['["approved"]', null],
    ["not json", null],
    [null, null],
  ])("parses %s", (raw, expected) => {
    expect(parseApprovalDecision(raw)).toEqual(expected);
  });
});

describe("redactApprovalEnvelope", () => {
  it("keeps the decision record and drops upstream_input", () => {
    const redacted = redactApprovalEnvelope(
      '{"decision":"approved","comment":"ship it","decided_by":"user-7","upstream_input":"## Confidential report"}',
    );
    expect(redacted).not.toContain("Confidential");
    expect(parseApprovalDecision(redacted)).toEqual({ decision: "approved", comment: "ship it", decidedBy: "user-7" });
  });

  it("returns null when the payload carries no decision", () => {
    expect(redactApprovalEnvelope(null)).toBeNull();
    expect(redactApprovalEnvelope("not json")).toBeNull();
    expect(redactApprovalEnvelope('{"comment":"undecided"}')).toBeNull();
  });
});

describe("decidedByLabel", () => {
  it("names the run creator, else nothing - never the raw id", () => {
    const run = { createdBy: "user-7", createdByName: "Ada Lovelace" };
    expect(decidedByLabel("user-7", run)).toBe("Ada Lovelace");
    expect(decidedByLabel("user-9", run)).toBeNull();
    expect(decidedByLabel("user-7", { createdBy: "user-7", createdByName: null })).toBeNull();
    expect(decidedByLabel("user-7", null)).toBeNull();
    expect(decidedByLabel(null, run)).toBeNull();
  });
});
