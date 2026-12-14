import type { Meta, StoryObj } from "@storybook/react-vite";

import type { WorkflowDetail } from "~/lib/workflows.mappers";
import type { ReliabilityStats } from "./published-overview-logic";
import { PublishedOverview } from "./published-overview";

const T0 = new Date(2026, 8, 1, 11, 58, 12).getTime();

const WORKFLOW: WorkflowDetail = {
  id: "wf-1",
  name: "Refund triage",
  description: "Reads each refund request, checks the order against policy, and routes anything over $500 to a person.",
  iconName: null,
  visibility: "org_level",
  teamIds: [],
  nodeCount: 4,
  triggerKinds: ["webhook"],
  connectorProviders: ["hubspot"],
  agentNames: ["Support Triage"],
  graphShape: null,
  cronExpression: null,
  cronTimezone: null,
  runCount: 0,
  lastRunAt: null,
  activeVersionId: "ver-3",
  activeVersionNumber: 3,
  createdBy: "user-1",
  createdByName: "Ada Park",
  createdAt: T0,
  updatedAt: T0,
  canWrite: false,
  sourceDraftId: null,
  pinned: false,
  orgName: "Acme",
  delistListingId: null,
  listingSourceId: null,
  activeVersion: null,
  hasWebhookToken: false,
  webhookUrl: null,
  webhookTokenRedacted: null,
  runsUrl: null,
};

const NEVER_RUN: ReliabilityStats = {
  sampleSize: 0,
  successRate: null,
  medianDurationMs: null,
  p95DurationMs: null,
  meanCost: null,
  meanTokens: null,
  recentOutcomes: [],
  recentFailed: 0,
  recentWaiting: 0,
};

const meta = {
  title: "Features/Workflow/PublishedOverview",
  component: PublishedOverview,
  decorators: [
    (Story) => (
      <div className="max-w-[880px]">
        <Story />
      </div>
    ),
  ],
  args: {
    workflow: WORKFLOW,
    isOwnWorkflow: false,
    draftVerb: "fork",
    destinations: [{ id: "ta-1", iconSlug: "hubspot", label: "HubSpot", writes: true }],
    outputDescription: null,
    reliability: NEVER_RUN,
    onRun: () => {},
    running: false,
    runDisabled: false,
    runDisabledReason: null,
    editing: false,
    onFork: () => {},
    onSeeAllRuns: () => {},
  },
} satisfies Meta<typeof PublishedOverview>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Nothing has run yet: every figure is a still ghost of what will land. */
export const NeverRun: Story = {};

export const Reliable: Story = {
  args: {
    workflow: { ...WORKFLOW, runCount: 128 },
    outputDescription: "A refund decision on the ticket, with the policy clause it rests on.",
    reliability: {
      sampleSize: 24,
      successRate: 0.92,
      medianDurationMs: 41_000,
      p95DurationMs: 96_000,
      meanCost: 0.14,
      meanTokens: 18_400,
      recentOutcomes: [
        ...Array.from({ length: 20 }, () => "succeeded" as const),
        "failed",
        "succeeded",
        "waiting",
        "succeeded",
      ],
      recentFailed: 1,
      recentWaiting: 1,
    },
  },
};
