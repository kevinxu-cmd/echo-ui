import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { useApprovalDraft } from "~/components/workflow/checkpoint-approval-card";
import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";
import { RunOverviewPanel, type RunOverviewApproval } from "./run-overview-panel";
import type { WorkflowConnectors } from "./use-workflow-connectors";

const T0 = new Date(2026, 8, 1, 11, 58, 12).getTime();

function step(over: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-2",
    nodeId: "review",
    nodeType: "human",
    agentId: null,
    agentName: null,
    status: "waiting",
    inputData: JSON.stringify({ refund: 120, order: 8812 }, null, 2),
    outputData: null,
    model: null,
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: null,
    cost: null,
    driftScore: null,
    driftFsmState: null,
    startedAt: T0,
    completedAt: null,
    durationMs: null,
    ...over,
  };
}

function detail(over: Partial<RunDetail> = {}): RunDetail {
  return {
    id: "run-1",
    workflowId: "wf-1",
    workflowName: "Refund triage",
    runNumber: 12,
    versionId: "ver-3",
    versionNumber: 3,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "manual",
    input: { ticket: 8812 },
    output: "Refund approved for order 8812.",
    error: null,
    runError: null,
    durationMs: 4200,
    totalTokens: 1558,
    totalCost: 0.0123,
    createdBy: "user-1",
    createdByName: "Org Admin",
    createdAt: T0,
    startedAt: T0,
    completedAt: T0 + 4200,
    steps: [],
    events: [],
    actions: [],
    ...over,
  };
}

/** Connected storage could not be listed: the cards offer a retry. */
const FAILED_CONNECTORS: WorkflowConnectors = {
  connections: [],
  loadFailed: true,
  load: () => {},
  browse: async () => [],
  downloadFile: async () => {
    throw new Error("unreachable in stories");
  },
};

const PRESET_FAILED = JSON.stringify({
  preset_error: "Couldn't open /Invoices/2026 on Google Drive.",
});

const meta = {
  title: "Features/Workflow/RunOverviewPanel",
  component: RunOverviewPanel,
  decorators: [
    (Story) => (
      <div className="flex w-[360px] flex-col rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <Story />
      </div>
    ),
  ],
  args: {
    detail: detail(),
    steps: [],
    status: null,
    runError: null,
    streaming: false,
    onSelectNode: () => {},
    approval: null,
    nodeNames: new Map([
      ["review", "Approve refund"],
      ["save", "Save the refund note"],
      ["upload", "Add the invoice"],
    ]),
  },
} satisfies Meta<typeof RunOverviewPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Succeeded: Story = {};

/** The run is open but its detail has not arrived: every section holds bones. */
export const Loading: Story = {
  args: { detail: null, streaming: true },
};

export const Failed: Story = {
  args: {
    detail: detail({ status: "failed", output: null }),
    runError: {
      type: "TimeoutError",
      message: "The Billing Assistant step did not answer within 120 seconds.",
      sourceNodeId: "billing",
    },
  },
};

/** A download step whose preset destination failed, with connected storage unreachable. */
export const SaveChoice: Story = {
  args: {
    detail: detail({ status: "waiting", output: null }),
    fileUploadAction: {
      step: step({
        id: "step-3",
        nodeId: "save",
        nodeType: "file_download",
        outputData: JSON.stringify({
          file_id: "file-1",
          filename: "refund-8812.pdf",
          size_bytes: 48_213,
          preset_error: "Couldn't open /Invoices/2026 on Google Drive.",
        }),
      }),
      canDecide: true,
      busy: false,
      onUpload: () => {},
      connectors: FAILED_CONNECTORS,
    },
  },
};

/** An upload step whose preset source failed. */
export const UploadNeeded: Story = {
  args: {
    detail: detail({ status: "waiting", output: null }),
    fileUploadAction: {
      step: step({ id: "step-3", nodeId: "upload", nodeType: "file_upload", outputData: PRESET_FAILED }),
      canDecide: true,
      busy: false,
      onUpload: () => {},
      connectors: FAILED_CONNECTORS,
    },
  },
};

/** The run screen owns the decision in progress; this stands in for it so the comment box types. */
function WithApprovalDraft({
  approval,
  ...props
}: Omit<ComponentProps<typeof RunOverviewPanel>, "approval"> & {
  approval: Omit<RunOverviewApproval, "draft" | "onDraftChange">;
}) {
  const [draft, onDraftChange] = useApprovalDraft(approval.step.id);
  return <RunOverviewPanel {...props} approval={{ ...approval, draft, onDraftChange }} />;
}

function approvalFor(canDecide: boolean) {
  return { step: step(), canDecide, busy: false, onDecision: () => {}, onRerun: () => {}, onOpenReview: () => {} };
}

export const ApprovalToDecide: Story = {
  args: { detail: detail({ status: "waiting", output: null }) },
  render: (args) => <WithApprovalDraft {...args} approval={approvalFor(true)} />,
};

export const ApprovalReadOnly: Story = {
  args: { detail: detail({ status: "waiting", output: null }) },
  render: (args) => <WithApprovalDraft {...args} approval={approvalFor(false)} />,
};
