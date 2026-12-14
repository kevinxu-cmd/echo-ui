import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunsStatsBand } from "./runs-stats-band";
import type { OrgRunStats } from "~/lib/workflows.mappers";

function stats(partial: Partial<OrgRunStats> = {}): OrgRunStats {
  return {
    total: 0,
    succeeded: 0,
    failed: 0,
    running: 0,
    waiting: 0,
    cancelled: 0,
    rejected: 0,
    pending: 0,
    medianDurationMs: null,
    ...partial,
  };
}

const meta = {
  title: "Features/Runs/RunsStatsBand",
  component: RunsStatsBand,
  args: {
    stats: stats({ total: 98, succeeded: 73, failed: 20, cancelled: 5, medianDurationMs: 3189 }),
  },
} satisfies Meta<typeof RunsStatsBand>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A mix of outcomes, with the median duration at the end. */
export const Default: Story = {};

/** Every run succeeded, so only the succeeded count shows. */
export const AllGreen: Story = {
  name: "All succeeded",
  args: { stats: stats({ total: 41, succeeded: 41, medianDurationMs: 820 }) },
};

/** The band for one workflow's runs. */
export const SingleWorkflow: Story = {
  args: { stats: stats({ total: 53, succeeded: 49, failed: 4, medianDurationMs: 2704 }) },
};

/** Runs still in progress and waiting on a decision count alongside the finished ones. */
export const Live: Story = {
  name: "Runs in progress",
  args: {
    stats: stats({
      total: 12,
      succeeded: 6,
      failed: 1,
      running: 3,
      waiting: 2,
      medianDurationMs: 45_000,
    }),
  },
};

/** No runs yet: the total reads 0, and no median shows. */
export const Empty: Story = { name: "No runs", args: { stats: stats() } };

/** A count for every status, each with its dot. */
export const EveryStatus: Story = {
  args: {
    stats: stats({
      total: 260,
      succeeded: 180,
      failed: 34,
      running: 12,
      waiting: 8,
      cancelled: 14,
      rejected: 12,
      medianDurationMs: 128_400,
    }),
  },
};
