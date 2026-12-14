import type { Meta, StoryObj } from "@storybook/react-vite";

import { StatTile } from "./stat-tile";

const meta = {
  title: "Molecules/StatTile",
  component: StatTile,
  argTypes: {
    valueColor: { control: "color" },
    children: { control: false },
  },
} satisfies Meta<typeof StatTile>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A label and a formatted value. */
export const Default: Story = {
  args: { label: "Sessions", value: "1,284" },
};

/** A large number, compacted before it is passed in. */
export const Compacted: Story = {
  args: { label: "Rounds", value: "12.9K" },
};

/** `qualifier` scopes the figure to 30 days, `valueColor` colors the value, and a chip after it names the state. */
export const WithQualifierAndChip: Story = {
  args: {
    label: "Avg alignment score",
    qualifier: "30d",
    value: "72.8",
    valueColor: "var(--accent-green)",
    children: (
      <span
        className="inline-flex items-center rounded-[10px] border border-solid px-2 py-0.5 text-[11px] font-medium leading-4"
        style={{
          color: "var(--accent-green)",
          backgroundColor: "var(--accent-green-tint)",
          borderColor: "color-mix(in srgb, var(--accent-green) 20%, transparent)",
        }}
      >
        Stable
      </span>
    ),
  },
};

/** With no data, pass "-" as the value. */
export const NoData: Story = {
  args: { label: "Drift rate", value: "-" },
};

/** `sub` adds a line of context under the value. */
export const WithSubtitle: Story = {
  args: {
    label: "Needs attention",
    value: "4",
    sub: "3 workflows \u00b7 1 agent",
  },
};

/** `delta` shows the change since the previous period, green when the change is good. */
export const WithDeltaGood: Story = {
  args: {
    label: "Runs",
    qualifier: "7d",
    value: "1,284",
    delta: { label: "+13%", direction: "up", tone: "good", title: "+148 vs the previous 7 days", ariaLabel: "up 13 percent" },
    sub: "12 running",
  },
};

/** The same pill turns red when the change is bad, such as more failed runs. */
export const WithDeltaBad: Story = {
  args: {
    label: "Failed runs",
    qualifier: "7d",
    value: "31",
    valueColor: "var(--accent-red)",
    delta: { label: "+22%", direction: "up", tone: "bad", title: "+6 vs the previous 7 days", ariaLabel: "up 22 percent" },
    sub: "8% of 402 finished",
  },
};

/** An unchanged figure gets a neutral pill. `sub={null}` keeps the empty context line, so the tile lines up with its neighbors. */
export const WithDeltaFlat: Story = {
  args: {
    label: "Chats",
    qualifier: "7d",
    value: "218",
    delta: { label: "0%", direction: "flat", tone: "neutral", title: "+1 vs the previous 7 days", ariaLabel: "no change" },
    sub: null,
  },
};

/** `spark` pins a small chart to the right of the value. */
export const WithSpark: Story = {
  args: {
    label: "Success rate",
    qualifier: "7d",
    value: "92.4%",
    valueColor: "var(--accent-yellow)",
    sub: "371 of 402 finished",
    spark: (
      <span className="flex h-6 items-end gap-[2px]">
        {[6, 10, 8, 14, 11, 18, 16].map((height, index) => (
          <span
            key={index}
            className="w-[3px] rounded-[1px] bg-[var(--border-default)]"
            style={{ height }}
          />
        ))}
      </span>
    ),
  },
};

/** Four tiles in a row, as they sit above a list. */
export const KpiRow: Story = {
  args: { label: "Sessions", value: "1,284" },
  render: () => (
    <div className="grid max-w-[720px] grid-cols-2 gap-2 sm:grid-cols-4">
      <StatTile label="Sessions" value="1,284" />
      <StatTile label="Rounds" value="12.9K" />
      <StatTile
        label="Avg alignment score"
        value="72.8"
        valueColor="var(--accent-green)"
      />
      <StatTile label="Drift rate" value="28.6%" />
    </div>
  ),
};

/** A row of tiles that mixes deltas, qualifiers, and context lines, as on the Audit Logs overview. */
export const OverviewRow: Story = {
  args: { label: "Runs", value: "1,284" },
  render: () => (
    <div className="grid max-w-[720px] grid-cols-2 gap-2 sm:grid-cols-4">
      <StatTile
        label="Needs attention"
        value="4"
        sub="3 workflows · 1 agent"
        delta={{ label: "-20%", direction: "down", tone: "good", title: "-1 vs the previous 7 days", ariaLabel: "down 20 percent" }}
      />
      <StatTile label="Waiting for approval" qualifier="now" value="6" sub="Store Knowledge Sync" />
      <StatTile
        label="Failed runs"
        qualifier="7d"
        value="31"
        valueColor="var(--accent-red)"
        sub="8% of 402 finished"
      />
      <StatTile label="Flagged chats" qualifier="24h" value="2" sub={null} />
    </div>
  ),
};
