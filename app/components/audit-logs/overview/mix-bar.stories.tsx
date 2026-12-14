import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";

import { MixBar } from "./mix-bar";

const withCard: Decorator = (Story) => (
  <div className="w-[420px] max-w-full rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-4">
    <Story />
  </div>
);

const meta = {
  title: "Features/Logs/MixBar",
  component: MixBar,
  decorators: [withCard],
  parameters: { router: { initialEntries: ["/audit-logs"] } },
  argTypes: { segments: { control: false } },
} satisfies Meta<typeof MixBar>;
export default meta;

type Story = StoryObj<typeof meta>;

const RUN_SEGMENTS = [
  {
    key: "failed",
    label: "Failed",
    count: 31,
    color: "var(--accent-red)",
    meta: "8% of finished",
    to: "/audit-logs/workflows?status=failed",
  },
  {
    key: "cancelled",
    label: "Cancelled",
    count: 4,
    color: "var(--text-muted)",
    meta: "by a person",
    to: "/audit-logs/workflows?status=cancelled",
  },
  {
    key: "waiting",
    label: "Waiting",
    count: 6,
    color: "var(--accent-dark-yellow)",
    hatched: true,
    meta: "6 open",
    to: "/audit-logs/workflows?status=waiting",
  },
  {
    key: "running",
    label: "Running",
    count: 12,
    color: "var(--accent-blue)",
    to: "/audit-logs/workflows?status=running",
  },
  {
    key: "succeeded",
    label: "Succeeded",
    count: 371,
    color: "var(--accent-green)",
    meta: "median 1m 20s",
    to: "/audit-logs/workflows?status=succeeded",
  },
];

/** Workflow runs by status, each row linking to the runs it counts. */
export const StatusMix: Story = {
  args: {
    segments: RUN_SEGMENTS,
    ariaLabel: "Runs by status, last 7 days",
    emptyLabel: "No runs in this period.",
  },
};

/** Chat rounds by state. */
export const ChatRounds: Story = {
  args: {
    ariaLabel: "Chat rounds by state, last 7 days",
    emptyLabel: "No rounds in this period.",
    segments: [
      {
        key: "assistantRefusal",
        label: "Refusal",
        count: 3,
        color: "var(--accent-blue)",
        meta: "2 chats flagged",
        to: "/audit-logs/chats?state=assistantRefusal",
      },
      {
        key: "severeDrift",
        label: "Severe drift",
        count: 18,
        color: "var(--accent-red)",
        meta: "4% of rounds",
        to: "/audit-logs/chats?state=severeDrift",
      },
      {
        key: "stable",
        label: "Stable",
        count: 402,
        color: "var(--accent-green)",
        meta: "avg score 74.1",
        to: "/audit-logs/chats?state=stable",
      },
    ],
  },
};

/** Without links, the rows are plain text. */
export const NoDrillTargets: Story = {
  name: "Without links",
  args: {
    ariaLabel: "Runs by status, last 7 days",
    segments: RUN_SEGMENTS.map(({ to: _to, ...segment }) => segment),
  },
};

/** Nothing to count: the empty label, and the rows marked to show anyway at zero. */
export const Empty: Story = {
  args: {
    ariaLabel: "Runs by status, last 7 days",
    emptyLabel: "No runs in this period.",
    segments: [
      {
        key: "succeeded",
        label: "Succeeded",
        count: 0,
        color: "var(--accent-green)",
        alwaysShow: true,
      },
      { key: "failed", label: "Failed", count: 0, color: "var(--accent-red)", alwaysShow: true },
    ],
  },
};
