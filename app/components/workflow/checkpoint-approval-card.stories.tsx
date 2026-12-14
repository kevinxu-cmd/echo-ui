import type { Meta, StoryObj } from "@storybook/react-vite";

import { serializeReviewPayload, type EmailReview } from "~/lib/review-payload";
import type { RunStepDetail } from "~/lib/workflows.mappers";

import { CheckpointApprovalCard, CheckpointReviewModal, useApprovalDraft } from "./checkpoint-approval-card";

const FILE_ID = "5a08e67a-d1f1-4d67-8eba-7be4211ef7f3";

const BLOCKED: EmailReview = {
  format: "email",
  status: "blocked",
  to: ["NWT-陳美玲 <meiling_chen@northwind-trading.example>"],
  cc: [
    "NWT-李佳穎 <jiaying_li@northwind-trading.example>",
    "NWT-黃志明 <zhiming_huang@northwind-trading.example>",
    '"Lin, Grace 林雅婷" <glin@harbor-minerals.example>',
    "海星 文件部 <docs@seastar-forwarding.example>",
  ],
  subject: "裝船通知／範例實業有限公司／NORTHWIND STAR V-012E／S/O:W210000001／結關:09/11",
  body: "Dear NWT-陳美玲\n附件為 S/O W210000001 裝船通知，結關日 09/11\n\nThanks.",
  attachments: [FILE_ID],
  notes: [
    "Shipper mismatch: the contact note is for 北風貿易, but the booking advice is addressed to 範例實業有限公司. Sending would deliver this booking to the wrong customer.",
    "The booking advice lists two S/O numbers; the subject uses W210000001.",
  ],
};

const base: RunStepDetail = {
  id: "step-2",
  nodeId: "node-2",
  nodeType: "checkpoint",
  agentId: null,
  agentName: null,
  status: "waiting",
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
  startedAt: 1,
  completedAt: null,
  durationMs: null,
};

const DOWNLOAD: RunStepDetail = {
  ...base,
  id: "step-1",
  nodeId: "node-1",
  nodeType: "file_download",
  status: "succeeded",
  outputData: JSON.stringify({ file_id: FILE_ID, filename: "裝船通知 公版 (edited)-edited.pdf" }),
};

const waiting = (payload: EmailReview): RunStepDetail => ({ ...base, inputData: serializeReviewPayload(payload) });
const noop = () => {};

function Card({ step }: { step: RunStepDetail }) {
  const [draft, onDraftChange] = useApprovalDraft(step.id);
  return (
    <div className="w-[380px]">
      <CheckpointApprovalCard
        runId="run-1"
        step={step}
        steps={[DOWNLOAD, step]}
        submitting={false}
        rerunCandidates={[]}
        draft={draft}
        onDraftChange={onDraftChange}
        onDecide={noop}
        onRerun={noop}
        onOpenReview={noop}
      />
    </div>
  );
}

const meta = {
  title: "Features/Workflow/CheckpointApproval",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Approve stays disabled until the override is ticked; Reject always works. */
export const BlockedEmailCard: Story = {
  render: () => <Card step={waiting(BLOCKED)} />,
};

export const ReadyEmailCard: Story = {
  render: () => <Card step={waiting({ ...BLOCKED, status: "ready", notes: [] })} />,
};

/** Any other input keeps the raw block. */
export const TextCard: Story = {
  render: () => <Card step={{ ...base, inputData: "STATUS: ready\nTo: meiling_chen@northwind-trading.example" }} />,
};

function Dialog({ step }: { step: RunStepDetail }) {
  const [draft, onDraftChange] = useApprovalDraft(step.id);
  return (
    <CheckpointReviewModal
      step={step}
      steps={[DOWNLOAD]}
      submitting={false}
      draft={draft}
      onDraftChange={onDraftChange}
      onDecide={noop}
      onClose={noop}
    />
  );
}

export const EmailReviewDialog: Story = {
  render: () => <Dialog step={waiting(BLOCKED)} />,
};

/** With no recipient in To, the card says where to add one. */
export const EmptyToEmailCard: Story = {
  render: () => <Card step={waiting({ ...BLOCKED, status: "ready", notes: [], to: [] })} />,
};

const FLAGGED: EmailReview = { ...BLOCKED, status: "ready", notes: [], to: ["", "Lin, Grace"] };

/** A blank entry or a name without an address is flagged, and Approve stays off until it is replaced or removed. */
export const FlaggedRecipientCard: Story = {
  render: () => <Card step={waiting(FLAGGED)} />,
};

export const FlaggedRecipientDialog: Story = {
  render: () => <Dialog step={waiting(FLAGGED)} />,
};
