import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunsFilterBar } from "./runs-filter-bar";
import { DEFAULT_RUNS_QUERY } from "./runs-url-state";

const WORKFLOWS = [
  { id: "w1", name: "Price & Stock Watch" },
  { id: "w2", name: "Support escalation" },
  { id: "w3", name: "Store Knowledge Sync" },
];

const meta = {
  title: "Features/Runs/RunsFilterBar",
  component: RunsFilterBar,
  args: {
    state: DEFAULT_RUNS_QUERY,
    workflows: WORKFLOWS,
    total: 9,
    onChange: () => {},
  },
  // Room below the bar for the longest menu to open in.
  parameters: { docs: { story: { height: 384 } } },
} satisfies Meta<typeof RunsFilterBar>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Rows grouped by workflow, with every filter at its default. Click a chip to open its menu. */
export const Unfiltered: Story = {};

/** Rows grouped by run instead, so the count reads in runs. */
export const IndividualRuns: Story = {
  args: { state: { ...DEFAULT_RUNS_QUERY, grain: "run" }, total: 248 },
};

/** One status filter applied: its chip reads back the choice and gets a stronger border. */
export const OneFilterActive: Story = {
  args: { state: { ...DEFAULT_RUNS_QUERY, grain: "run", statuses: ["failed"] }, total: 20 },
};

/** Every filter applied, with a search and a date range. */
export const EverythingNarrowed: Story = {
  args: {
    state: {
      ...DEFAULT_RUNS_QUERY,
      grain: "run",
      workflowIds: ["w1"],
      statuses: ["failed"],
      triggers: ["cron"],
      range: "7d",
      q: "timeout",
    },
    total: 3,
  },
};

/** Several values picked in one menu: each chip shows the first and a +N count for the rest. */
export const SeveralPicked: Story = {
  args: {
    state: {
      ...DEFAULT_RUNS_QUERY,
      grain: "run",
      workflowIds: ["w1", "w2"],
      statuses: ["failed", "rejected"],
      triggers: ["cron", "webhook", "manual"],
    },
    total: 12,
  },
};

/** The widest date range, All time. */
export const AllTime: Story = {
  args: { state: { ...DEFAULT_RUNS_QUERY, grain: "run", range: "all" }, total: 1284 },
};

/** A search that matches nothing, so the count reads 0 workflows. */
export const NoResults: Story = {
  args: { state: { ...DEFAULT_RUNS_QUERY, q: "nothing matches this" }, total: 0 },
};

/** More than ten workflows: open the workflow menu to see its filter field above the scrolling list. */
export const ManyWorkflows: Story = {
  parameters: { docs: { story: { height: 488 } } },
  args: {
    workflows: Array.from({ length: 30 }, (_, i) => ({ id: `w${i}`, name: `Workflow ${i + 1}` })),
    total: 30,
  },
};
