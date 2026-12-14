import { describe, expect, it } from "vitest";

import { runToastDescriptor } from "./run-toast";
import type { RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";

function step(overrides: Partial<RunStepDetail> & { id: string; nodeId: string }): RunStepDetail {
  return {
    nodeType: "agent",
    agentId: null,
    agentName: null,
    status: "succeeded",
    inputData: null,
    outputData: null,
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
    ...overrides,
  };
}

const NODE_LABELS = { n1: "Fetch customer", n2: "Classify intent", n3: "Send reply" };

function describeRun(
  status: WorkflowRunStatus | null,
  extra: Partial<Parameters<typeof runToastDescriptor>[0]> = {},
) {
  return runToastDescriptor({
    status,
    steps: [],
    workflowName: "Support Escalation",
    nodeLabels: NODE_LABELS,
    canMutate: true,
    saveChoiceLabel: "Choose where to save",
    ...extra,
  });
}

const kinds = (descriptor: ReturnType<typeof runToastDescriptor>) =>
  descriptor.actions.map((action) => action.kind);

describe("runToastDescriptor", () => {
  describe("in flight", () => {
    it("reports the running step by label, and never auto-dismisses", () => {
      const descriptor = describeRun("running", {
        steps: [
          step({ id: "s1", nodeId: "n1" }),
          step({ id: "s2", nodeId: "n2", status: "running" }),
        ],
      });
      expect(descriptor.tone).toBe("loading");
      expect(descriptor.title).toBe("Running Support Escalation");
      expect(descriptor.description).toBe("Step 2 of 2 · Classify intent");
      expect(descriptor.duration).toBeNull();
      expect(kinds(descriptor)).toEqual(["stop", "viewTrace"]);
    });

    it("puts View trace, not Stop, in the solid slot Approve held, so a second click cannot cancel the run", () => {
      const waiting = describeRun("waiting", {
        steps: [step({ id: "s1", nodeId: "n1", nodeType: "checkpoint", status: "waiting" })],
      });
      const running = describeRun("running", {
        steps: [
          step({ id: "s1", nodeId: "n1", nodeType: "checkpoint" }),
          step({ id: "s2", nodeId: "n2", status: "running" }),
        ],
      });
      const solid = (descriptor: ReturnType<typeof runToastDescriptor>) => descriptor.actions.at(-1);
      expect(solid(waiting)).toMatchObject({ kind: "approve", quiet: false });
      expect(solid(running)).toMatchObject({ kind: "viewTrace", quiet: false });
      expect(running.actions[0]).toMatchObject({ kind: "stop", quiet: true });
    });

    it("uses the definition's node count as the denominator when it is bigger", () => {
      const descriptor = describeRun("running", {
        steps: [step({ id: "s1", nodeId: "n1", status: "running" })],
        expectedSteps: 7,
      });
      expect(descriptor.description).toBe("Step 1 of 7 · Fetch customer");
    });

    it("falls back to the last started step when nothing is running yet", () => {
      const descriptor = describeRun("running", {
        steps: [step({ id: "s1", nodeId: "n1" }), step({ id: "s2", nodeId: "n2" })],
      });
      expect(descriptor.description).toBe("Step 2 of 2 · Classify intent");
    });

    it("says it is starting before any step arrives", () => {
      expect(describeRun("pending").description).toBe("Starting…");
      // Status has not been reported at all yet.
      expect(describeRun(null).tone).toBe("loading");
    });

    it("falls back to the node type when there is no label", () => {
      const descriptor = describeRun("running", {
        steps: [step({ id: "s1", nodeId: "unlabelled", status: "running" })],
      });
      expect(descriptor.description).toBe("Step 1 of 1 · Agent");
    });
  });

  describe("waiting at a checkpoint", () => {
    it("offers the decision and stays until it gets one", () => {
      const descriptor = describeRun("waiting", {
        steps: [
          step({ id: "s1", nodeId: "n1" }),
          step({ id: "s2", nodeId: "n2", nodeType: "checkpoint", status: "waiting" }),
        ],
      });
      expect(descriptor.tone).toBe("warning");
      expect(descriptor.title).toBe("Waiting for approval");
      expect(descriptor.description).toBe("Classify intent");
      expect(descriptor.duration).toBeNull();
      expect(kinds(descriptor)).toEqual(["reject", "approve"]);
      expect(descriptor.waitingStepId).toBe("s2");
    });

    it("targets the LAST waiting row, since a rerun leaves a stale one behind", () => {
      const descriptor = describeRun("waiting", {
        steps: [
          step({ id: "stale", nodeId: "n2", status: "waiting" }),
          step({ id: "live", nodeId: "n2", status: "waiting" }),
        ],
      });
      expect(descriptor.waitingStepId).toBe("live");
    });

    it("sends an email approval to its review instead of approving it unseen", () => {
      const email = JSON.stringify({
        format: "email",
        status: "ready",
        to: ["ada@example.com"],
        cc: [],
        subject: "Shipping notice",
        body: "Attached.",
        attachments: [],
        notes: [],
      });
      const descriptor = describeRun("waiting", {
        steps: [step({ id: "s2", nodeId: "n2", nodeType: "checkpoint", status: "waiting", inputData: email })],
      });
      expect(descriptor.title).toBe("Waiting for approval");
      expect(descriptor.actions).toEqual([{ kind: "review", label: "Review", quiet: false }]);
    });
  });

  describe("waiting for an agent step's inputs", () => {
    it("sends the person to the run's fill-in card instead of approving", () => {
      const descriptor = describeRun("waiting", {
        steps: [step({ id: "s1", nodeId: "n1", status: "waiting" })],
      });
      expect(descriptor.title).toBe("Waiting for your input");
      expect(descriptor.actions.map((action) => action.label)).toEqual(["Cancel", "Fill in"]);
      expect(kinds(descriptor)).toEqual(["stop", "viewTrace"]);
    });
  });

  describe("waiting for a file upload", () => {
    const uploadSteps = [
      step({ id: "s1", nodeId: "n1" }),
      step({ id: "s2", nodeId: "n2", nodeType: "file_upload", status: "waiting" }),
    ];

    it("asks for the file, and offers Cancel since an upload cannot be rejected", () => {
      const descriptor = describeRun("waiting", { steps: uploadSteps });
      expect(descriptor.tone).toBe("warning");
      expect(descriptor.title).toBe("Waiting for upload");
      expect(descriptor.description).toBe("Classify intent");
      expect(descriptor.duration).toBeNull();
      expect(descriptor.actions.map((action) => action.label)).toEqual(["Cancel", "Upload"]);
      // Cancel goes through the same run cancellation as Stop.
      expect(kinds(descriptor)).toEqual(["stop", "upload"]);
      expect(descriptor.waitingStepId).toBe("s2");
    });

    it("keeps approval wording when the waiting step is a checkpoint", () => {
      const descriptor = describeRun("waiting", {
        steps: [
          step({ id: "s1", nodeId: "n1", nodeType: "file_upload" }),
          step({ id: "s2", nodeId: "n2", nodeType: "checkpoint", status: "waiting" }),
        ],
      });
      expect(descriptor.title).toBe("Waiting for approval");
      expect(kinds(descriptor)).toEqual(["reject", "approve"]);
    });
  });

  describe("failed", () => {
    it("names the failing node and offers Resume, with no auto-dismiss", () => {
      const descriptor = describeRun("failed", {
        error: "Rate limit exceeded",
        errorNodeId: "n2",
      });
      expect(descriptor.tone).toBe("error");
      expect(descriptor.title).toBe("Run failed at Classify intent");
      expect(descriptor.description).toBe("Rate limit exceeded");
      expect(descriptor.duration).toBeNull();
      expect(kinds(descriptor)).toEqual(["viewTrace", "resume"]);
    });

    it("names an unlabelled failing node by its step, never its id", () => {
      const descriptor = describeRun("failed", {
        errorNodeId: "9f1c2b7e-0000-4000-8000-000000000001",
        steps: [step({ id: "s1", nodeId: "9f1c2b7e-0000-4000-8000-000000000001", nodeType: "loop", status: "failed" })],
      });
      expect(descriptor.title).toBe("Run failed at Loop");
    });

    it("falls back to the workflow name when no node is blamed", () => {
      const descriptor = describeRun("failed", { error: "  " });
      expect(descriptor.title).toBe("Support Escalation failed");
      // Whitespace-only errors are dropped rather than rendered blank.
      expect(descriptor.description).toBeNull();
    });
  });

  describe("settled", () => {
    it("summarizes a succeeded run and clears itself", () => {
      const descriptor = describeRun("succeeded", {
        steps: [
          step({ id: "s1", nodeId: "n1", tokenUsage: { promptTokens: 400, completionTokens: 300 } }),
          step({ id: "s2", nodeId: "n2", tokenUsage: { promptTokens: 300, completionTokens: 100 } }),
        ],
        durationMs: 4200,
      });
      expect(descriptor.tone).toBe("success");
      expect(descriptor.title).toBe("Support Escalation finished");
      expect(descriptor.description).toBe("2 steps · 4.2s · 1,100 tokens");
      expect(descriptor.duration).toBeGreaterThan(0);
      expect(kinds(descriptor)).toEqual(["viewTrace"]);
    });

    it("singularizes one step and omits absent metrics", () => {
      const descriptor = describeRun("succeeded", { steps: [step({ id: "s1", nodeId: "n1" })] });
      expect(descriptor.description).toBe("1 step");
    });

    it("reports a cancelled run quietly", () => {
      const descriptor = describeRun("cancelled");
      expect(descriptor.tone).toBe("default");
      expect(descriptor.title).toBe("Support Escalation stopped");
      expect(descriptor.duration).toBeGreaterThan(0);
    });
  });

  describe("when the viewer did not start the run", () => {
    it.each([
      ["running", []],
      ["failed", []],
      ["waiting", [step({ id: "s1", nodeId: "n2", status: "waiting" })]],
      ["waiting", [step({ id: "s1", nodeId: "n2", nodeType: "file_upload", status: "waiting" })]],
    ] as const)("offers only View trace while %s", (status, steps) => {
      expect(kinds(describeRun(status, { steps: [...steps], canMutate: false }))).toEqual(["viewTrace"]);
    });
  });
});
