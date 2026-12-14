import { describe, expect, it } from "vitest";

import {
  workflowAgentNodeSubtitle,
  workflowAgentSummaryRows,
  workflowHumanSummaryRows,
  workflowNodeOutputPills,
  workflowNodeSummaryHasExpandedContent,
  workflowNodeSummaryShowsSubtitle,
  workflowTriggerSummaryRows,
  type WorkflowNodeSummaryRow,
} from "~/components/workflow/canvas";
import type { CanvasTrigger, TriggerDefinition } from "~/components/workflow/canvas-model";
import type { RunStepDetail } from "~/lib/workflows.mappers";

function runStep(outputData: string | null): RunStepDetail {
  return {
    id: "s1",
    nodeId: "n1",
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: null,
    outputData,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    model: null,
    startedAt: null,
    completedAt: null,
    durationMs: null,
  };
}

function labels(rows: WorkflowNodeSummaryRow[]): string[] {
  return rows.map((r) => r.label);
}

function valueOf(rows: WorkflowNodeSummaryRow[], label: string): string | undefined {
  return rows.find((r) => r.label === label)?.value;
}

function definition(partial: Partial<TriggerDefinition> & { id: string }): TriggerDefinition {
  return { ...partial };
}

function trigger(definitions: TriggerDefinition[], rest: Partial<CanvasTrigger> = {}): CanvasTrigger {
  return { id: "t1", x: 0, y: 0, definitions, ...rest };
}

const schedule = (id: string) =>
  definition({
    id,
    triggerAddKind: "schedule",
    scheduleTimeLocal: "09:00",
    scheduleRepeat: "weekly",
    scheduleWeekdays: [1],
    scheduleTimezone: "UTC",
  });

describe("workflowNodeSummaryShowsSubtitle", () => {
  it("hides a missing or blank subtitle", () => {
    expect(workflowNodeSummaryShowsSubtitle("Webhook", undefined)).toBe(false);
    expect(workflowNodeSummaryShowsSubtitle("Webhook", "   ")).toBe(false);
  });

  it("hides a subtitle that only repeats the title", () => {
    expect(workflowNodeSummaryShowsSubtitle("Webhook", "Webhook")).toBe(false);
    expect(workflowNodeSummaryShowsSubtitle("Webhook", "  webhook ")).toBe(false);
  });

  it("keeps a subtitle that adds something", () => {
    expect(workflowNodeSummaryShowsSubtitle("Webhook", "POST /run")).toBe(true);
  });
});

describe("workflowNodeSummaryHasExpandedContent", () => {
  it("is false when there is nothing to show", () => {
    expect(workflowNodeSummaryHasExpandedContent([], [], null)).toBe(false);
    expect(workflowNodeSummaryHasExpandedContent([], [], null, "   ")).toBe(false);
  });

  it("is true for rows, pills, a run step, or an empty note", () => {
    expect(workflowNodeSummaryHasExpandedContent([{ label: "Merge", value: "Concatenate" }], [], null)).toBe(true);
    expect(workflowNodeSummaryHasExpandedContent([], ["reply"], null)).toBe(true);
    expect(workflowNodeSummaryHasExpandedContent([], [], runStep(null))).toBe(true);
    expect(workflowNodeSummaryHasExpandedContent([], [], null, "No node overrides")).toBe(true);
  });
});

describe("workflowNodeOutputPills", () => {
  it("has no static fallback - an unrun node shows no pills", () => {
    expect(workflowNodeOutputPills(null)).toEqual([]);
    expect(workflowNodeOutputPills("   ")).toEqual([]);
    expect(workflowNodeOutputPills("plain text reply")).toEqual([]);
    expect(workflowNodeOutputPills("[1,2,3]")).toEqual([]);
  });

  it("derives field names from real run output", () => {
    expect(workflowNodeOutputPills(runStep('{"decision":"approved","comment":"ok"}').outputData)).toEqual([
      "decision",
      "comment",
    ]);
  });

  it("caps the pill list", () => {
    const wide = JSON.stringify(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, i])));
    expect(workflowNodeOutputPills(wide)).toHaveLength(8);
  });
});

describe("workflowAgentSummaryRows", () => {
  it("never renders a placeholder for an unset field", () => {
    const rows = workflowAgentSummaryRows({
      linked: true,
      model: "gpt-4o-mini",
      promptOverride: "   ",
      nodeInput: "",
      outputFormat: null,
    });
    expect(rows).toEqual([]);
  });

  it("renders only the fields that are set", () => {
    const rows = workflowAgentSummaryRows({
      linked: true,
      model: "gpt-4o-mini",
      promptOverride: "Answer in German",
      nodeInput: "{{upstream}}",
      outputFormat: "JSON",
    });
    expect(labels(rows)).toEqual(["System prompt", "Input", "Output format"]);
    expect(valueOf(rows, "Input")).toBe("{{upstream}}");
  });

  it("truncates long prompt and input overrides", () => {
    const rows = workflowAgentSummaryRows({
      linked: true,
      promptOverride: "p".repeat(200),
      nodeInput: "i".repeat(200),
    });
    expect(valueOf(rows, "System prompt")).toBe(`${"p".repeat(80)}…`);
    expect(valueOf(rows, "Input")).toBe(`${"i".repeat(80)}…`);
  });

  it("shows enabled/total tool count", () => {
    expect(
      valueOf(workflowAgentSummaryRows({ linked: true, model: "gpt-4o-mini", toolCount: 5, enabledToolIds: ["a", "b", "c", "d", "e"] }), "Tools"),
    ).toBe("5/5 enabled");
    expect(
      valueOf(
        workflowAgentSummaryRows({ linked: true, toolCount: 5, enabledToolIds: ["a", "b", "c"] }),
        "Tools",
      ),
    ).toBe("3/5 enabled");
  });

  it("drops any row the subtitle already shows verbatim", () => {
    // Subtitle "5 tools" - the Tools row would repeat it when all enabled.
    expect(labels(workflowAgentSummaryRows({ linked: true, toolCount: 5, enabledToolIds: ["a", "b", "c", "d", "e"] }))).not.toContain("Tools");
    // Unless not all tools are enabled, showing the breakdown the subtitle lacks.
    expect(
      labels(workflowAgentSummaryRows({ linked: true, toolCount: 5, enabledToolIds: ["a"] })),
    ).toContain("Tools");
    // Subtitle "Format: JSON" - the Output format row would repeat it.
    expect(
      labels(workflowAgentSummaryRows({ linked: true, outputFormat: "JSON" })),
    ).not.toContain("Output format");
    // Subtitle is the embedded-trigger summary - the row would be byte-identical.
    expect(
      labels(
        workflowAgentSummaryRows({
          linked: true,
          definitions: [definition({ id: "d1", triggerAddKind: "webhook" })],
        }),
      ),
    ).not.toContain("Embedded trigger");
  });

  it("surfaces merge and failure policies only when set on the node", () => {
    expect(labels(workflowAgentSummaryRows({ linked: true }))).not.toContain("Merge");
    const rows = workflowAgentSummaryRows({
      linked: true,
      mergeStrategy: "json_object",
      onFailure: "continue",
    });
    expect(rows).toEqual([
      { label: "Merge", value: "JSON object" },
      { label: "On failure", value: "Continue" },
    ]);
  });
});

describe("workflowAgentNodeSubtitle", () => {
  it("asks an unlinked node to link an agent", () => {
    expect(workflowAgentNodeSubtitle({ linked: false })).toBe("Link an agent from the library");
  });

  it("has no subtitle when a linked agent knows nothing else", () => {
    expect(workflowAgentNodeSubtitle({ linked: true })).toBeUndefined();
  });

  it("prefers model, then tool count, then output format, then embedded trigger", () => {
    expect(workflowAgentNodeSubtitle({ linked: true, model: "gpt-4o-mini", toolCount: 2 })).toBe("gpt-4o-mini");
    expect(workflowAgentNodeSubtitle({ linked: true, toolCount: 1, enabledToolIds: ["a"] })).toBe("1 tool");
    expect(workflowAgentNodeSubtitle({ linked: true, toolCount: 3, enabledToolIds: ["a", "b"] })).toBe("2 tools");
    expect(workflowAgentNodeSubtitle({ linked: true, outputFormat: "JSON" })).toBe("Format: JSON");
    expect(
      workflowAgentNodeSubtitle({
        linked: true,
        definitions: [definition({ id: "d1", triggerAddKind: "file_upload" })],
      }),
    ).toBe("File upload - attach a file when you Run");
  });
});

describe("workflowTriggerSummaryRows", () => {
  it("drops the Triggers row when the card title already names the single kind", () => {
    const rows = workflowTriggerSummaryRows(trigger([schedule("d1")]));
    expect(labels(rows)).not.toContain("Triggers");
  });

  it("names the distinct kinds once the node carries more than one trigger", () => {
    const rows = workflowTriggerSummaryRows(
      trigger([schedule("d1"), definition({ id: "d2", triggerAddKind: "webhook" })]),
    );
    expect(valueOf(rows, "Triggers")).toBe("Schedule, Webhook");
  });

  it("only shows the Schedule row once the subtitle stops summarizing every schedule", () => {
    expect(labels(workflowTriggerSummaryRows(trigger([schedule("d1"), schedule("d2")])))).not.toContain("Schedule");
    const rows = workflowTriggerSummaryRows(trigger([schedule("d1"), schedule("d2"), schedule("d3")]));
    expect(valueOf(rows, "Schedule")).toBe("09:00 · Mon · UTC · 09:00 · Mon · UTC · 09:00 · Mon · UTC");
  });

  it("keeps the actionable webhook, file-upload, and legacy-api rows", () => {
    const rows = workflowTriggerSummaryRows(
      trigger([
        definition({ id: "d1", triggerAddKind: "webhook" }),
        definition({ id: "d2", triggerAddKind: "file_upload" }),
        definition({ id: "d3", triggerAddKind: "api" }),
      ]),
    );
    expect(labels(rows)).toEqual(["Triggers", "Trigger", "Webhook", "File upload"]);
  });

  it("replaces the Event row with a repo filter, and only when one is set", () => {
    const noFilter = workflowTriggerSummaryRows(
      trigger([definition({ id: "d1", triggerAddKind: "event", eventProvider: "github", eventName: "issue_opened" })]),
    );
    expect(labels(noFilter)).toEqual([]);
    const filtered = workflowTriggerSummaryRows(
      trigger([definition({ id: "d1", triggerAddKind: "event", eventRepoFilter: "acme/api" })]),
    );
    expect(filtered).toEqual([{ label: "Repo filter", value: "acme/api" }]);
  });
});

describe("workflowHumanSummaryRows", () => {
  it("renders nothing for a bare checkpoint", () => {
    expect(workflowHumanSummaryRows({})).toEqual([]);
    expect(workflowHumanSummaryRows({ prompt: "  " })).toEqual([]);
  });

  it("surfaces the approver instruction, truncated", () => {
    expect(workflowHumanSummaryRows({ prompt: "Check the refund amount" })).toEqual([
      { label: "Instructions", value: "Check the refund amount" },
    ]);
    expect(valueOf(workflowHumanSummaryRows({ prompt: "x".repeat(120) }), "Instructions")).toBe(
      `${"x".repeat(80)}…`,
    );
  });
});
