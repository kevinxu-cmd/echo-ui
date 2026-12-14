import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";
import { RunVerdictLine } from "./run-verdict-line";

const STARTED = Date.UTC(2026, 8, 24, 6, 0, 0);
// Five minutes after the run started, so it reads "5m ago".
const NOW = STARTED + 5 * 60_000;

const step = (
  overrides: Partial<RunStepDetail> & Pick<RunStepDetail, "id" | "nodeId" | "status">,
): RunStepDetail => ({
  nodeType: "agent",
  agentId: null,
  agentName: null,
  inputData: null,
  outputData: null,
  model: "claude-opus-5",
  routedTo: null,
  loopIndex: null,
  attempt: 1,
  error: null,
  tokenUsage: null,
  cost: null,
  driftScore: null,
  driftFsmState: null,
  startedAt: STARTED,
  completedAt: STARTED + 12_000,
  durationMs: 12_000,
  ...overrides,
});

const STEPS: RunStepDetail[] = [
  step({ id: "s0", nodeId: "n-trigger", nodeType: "trigger", status: "succeeded", durationMs: 40 }),
  step({ id: "s1", nodeId: "n-extract", status: "succeeded" }),
  step({ id: "s2", nodeId: "n-classify", status: "succeeded", durationMs: 7_400 }),
];

const DETAIL: RunDetail = {
  id: "run-12",
  workflowId: "wf-1",
  workflowName: "Vendor contract intake",
  runNumber: 12,
  versionId: "ver-4",
  versionNumber: 4,
  sourceDraftId: null,
  sourceDraftVersionId: null,
  status: "succeeded",
  triggerType: "webhook",
  input: null,
  output: null,
  error: null,
  runError: null,
  durationMs: 19_440,
  totalTokens: 12_840,
  totalCost: 0.1841,
  createdBy: "user-1",
  createdByName: "Jordan Reyes",
  createdAt: STARTED,
  startedAt: STARTED,
  completedAt: STARTED + 19_440,
  steps: STEPS,
  events: [],
  actions: [],
};

const STEP_NAMES: Record<string, string> = {
  "n-trigger": "Webhook",
  "n-extract": "Extract clauses",
  "n-classify": "Classify risk",
};

const meta = {
  title: "Features/Workflow/RunVerdictLine",
  component: RunVerdictLine,
  args: {
    status: "succeeded",
    runError: null,
    steps: STEPS,
    detail: DETAIL,
    nowMs: NOW,
    versionLabel: "v4",
  },
  argTypes: {
    steps: { control: false },
    detail: { control: false },
    runError: { control: false },
    resolveNodeLabel: { control: false },
    onSelectNode: { control: false },
  },
  decorators: [
    // The line sits at the top of a run's panel, above its map.
    (Story) => (
      <div className="max-w-[720px] overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <Story />
        <div className="h-12" />
      </div>
    ),
  ],
} satisfies Meta<typeof RunVerdictLine>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A run that finished without a problem: the verdict, the time its steps took,
 * its cost and tokens, and at the right, the run's name, version, and when it
 * started.
 */
export const Clean: Story = {
  name: "Clean run",
  render: () => (
    <RunVerdictLine
      status="succeeded"
      runError={null}
      steps={STEPS}
      detail={DETAIL}
      nowMs={NOW}
      versionLabel="v4"
    />
  ),
};

/** A failed run names the step it failed at. Click the step's name to select it on the map. */
export const Failed: Story = {
  name: "Failed at a step",
  render: () => (
    <RunVerdictLine
      status="failed"
      runError={{
        type: "model_error",
        message: "The model returned invalid JSON after 3 attempts.",
        sourceNodeId: "n-classify",
      }}
      steps={[
        STEPS[0]!,
        STEPS[1]!,
        step({ id: "s2", nodeId: "n-classify", status: "failed", error: "Invalid JSON" }),
      ]}
      detail={{ ...DETAIL, status: "failed" }}
      nowMs={NOW}
      versionLabel="v4"
      resolveNodeLabel={(nodeId) => STEP_NAMES[nodeId] ?? nodeId}
      onSelectNode={() => {}}
    />
  ),
};

/**
 * A run paused at an approval step, waiting for someone to decide. The time
 * spent waiting does not count toward the machine time.
 */
export const Blocked: Story = {
  name: "Blocked at approval",
  args: {
    status: "waiting",
    steps: [
      ...STEPS,
      step({ id: "s3", nodeId: "n-review", nodeType: "checkpoint", status: "waiting", model: null, completedAt: null, durationMs: null }),
    ],
    detail: { ...DETAIL, status: "waiting", completedAt: null, durationMs: null },
  },
};

/** A run someone rejected at an approval step. */
export const Rejected: Story = {
  name: "Rejected at approval",
  args: {
    status: "rejected",
    steps: [
      ...STEPS,
      step({ id: "s3", nodeId: "n-review", nodeType: "checkpoint", status: "rejected", model: null }),
    ],
    detail: { ...DETAIL, status: "rejected" },
  },
};

/** A run someone stopped before it finished. */
export const Cancelled: Story = {
  args: { status: "cancelled", detail: { ...DETAIL, status: "cancelled" } },
};

/** A run still in progress. The cost and tokens appear once it finishes. */
export const Running: Story = {
  args: {
    status: "running",
    steps: [
      STEPS[0]!,
      step({ id: "s1", nodeId: "n-extract", status: "running", completedAt: null, durationMs: null }),
    ],
    detail: { ...DETAIL, status: "running", completedAt: null, durationMs: null, totalCost: null, totalTokens: null },
  },
};

/** A run waiting its turn to start. */
export const Queued: Story = {
  args: {
    status: "pending",
    steps: [],
    detail: {
      ...DETAIL,
      status: "pending",
      createdAt: NOW - 30_000,
      startedAt: null,
      completedAt: null,
      durationMs: null,
      totalCost: null,
      totalTokens: null,
    },
  },
};

/** A run that has waited in the queue for more than two minutes gets a warning saying how long. */
export const StalledInQueue: Story = {
  name: "Stuck in the queue",
  args: {
    status: "pending",
    steps: [],
    detail: {
      ...DETAIL,
      status: "pending",
      startedAt: null,
      completedAt: null,
      durationMs: null,
      totalCost: null,
      totalTokens: null,
    },
  },
};

/** Before the run's full record loads, the line shows the verdict alone. */
export const VerdictOnly: Story = {
  name: "Verdict only",
  args: { detail: null, versionLabel: null },
};
