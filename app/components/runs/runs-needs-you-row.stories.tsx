import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunSummary } from "~/lib/workflows.mappers";
import { RunsNeedsYouRow } from "./runs-needs-you-row";

const VIEWER = "user-1";
const WAITING_SINCE = 1_770_000_000_000;
const NOW = WAITING_SINCE + 14 * 60_000;

const RUN: RunSummary = {
  id: "run-9",
  workflowId: "wf-1",
  workflowName: "Support escalation",
  runNumber: 4811,
  versionNumber: 12,
  sourceDraftId: null,
  sourceDraftVersionId: null,
  status: "waiting",
  triggerType: "webhook",
  input: null,
  nodeCount: 5,
  succeededCount: 2,
  failedCount: 0,
  durationMs: null,
  totalTokens: null,
  totalCost: null,
  createdBy: VIEWER,
  createdByName: "Jordan Reyes",
  createdAt: WAITING_SINCE,
  startedAt: WAITING_SINCE,
  completedAt: null,
};

const meta = {
  title: "Features/Runs/RunsNeedsYouRow",
  component: RunsNeedsYouRow,
  args: {
    run: RUN,
    question: "Approve the refund of $420 to Acme Corp?",
    stepId: "step-3",
    waitingSince: WAITING_SINCE,
    nowMs: NOW,
    viewerId: VIEWER,
    busy: false,
    onDecide: () => {},
  },
  decorators: [
    (Story) => (
      <div className="max-w-[860px] p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof RunsNeedsYouRow>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A run the viewer started, so the row offers Approve and Reject. */
export const Mine: Story = { name: "Started by you" };

/** A run someone else started: only they can decide it, so the row says whom it is waiting on. */
export const SomeoneElses: Story = {
  name: "Started by someone else",
  args: { run: { ...RUN, createdBy: "someone-else" } },
};

/** Without the waiting step's details, the row says it is waiting for a decision and offers only Open run. */
export const DetailUnavailable: Story = {
  name: "Details unavailable",
  args: { stepId: null, question: null },
};

export const EmailToReview: Story = {
  args: { question: "Send the shipping notice?", reviewFormat: "email" },
};
