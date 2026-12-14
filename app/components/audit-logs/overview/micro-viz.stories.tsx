import type { Meta, StoryObj } from "@storybook/react-vite";

import type { VizSegment } from "~/utils/audit-logs-overview";
import { DistributionStrip, Gauge, Meter, MicroBars } from "./micro-viz";

const RUN_SEGMENTS: VizSegment[] = [
  { key: "failed", label: "Failed", count: 6, color: "var(--accent-red)" },
  { key: "cancelled", label: "Cancelled", count: 2, color: "var(--text-muted)" },
  { key: "waiting", label: "Waiting", count: 3, color: "var(--accent-yellow)", hatched: true },
  { key: "running", label: "Running", count: 4, color: "var(--accent-blue)" },
  { key: "succeeded", label: "Succeeded", count: 61, color: "var(--accent-green)" },
];

const ROUND_SEGMENTS: VizSegment[] = [
  { key: "drift", label: "Drift", count: 14, color: "var(--accent-yellow)" },
  { key: "refusal", label: "Refusal", count: 3, color: "var(--accent-blue)" },
  { key: "stable", label: "Stable", count: 122, color: "var(--accent-green)" },
];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <span className="w-40 shrink-0 text-small text-[var(--text-muted)]">{label}</span>
      {children}
    </div>
  );
}

const meta = {
  title: "Features/Logs/MicroViz",
  parameters: { layout: "padded" },
} satisfies Meta;
export default meta;

type Story = StoryObj;

export const Stack: Story = {
  render: () => (
    <div className="flex w-[420px] max-w-full flex-col gap-4">
      <Row label="Runs, in a tile">
        <MicroBars segments={RUN_SEGMENTS} ariaLabel="Runs by status" />
      </Row>
      <Row label="Rounds, in a tile">
        <MicroBars segments={ROUND_SEGMENTS} ariaLabel="Rounds by state" />
      </Row>
      <Row label="In a table row (6px)">
        <MicroBars segments={RUN_SEGMENTS} height={16} />
      </Row>
      <Row label="One failure in 999">
        <MicroBars
          segments={[
            { key: "failed", label: "Failed", count: 1, color: "var(--accent-red)" },
            { key: "succeeded", label: "Succeeded", count: 999, color: "var(--accent-green)" },
          ]}
        />
      </Row>
      <Row label="Nothing yet">
        <MicroBars segments={[]} />
      </Row>
    </div>
  ),
};

export const Meters: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Row label="Healthy (96%)">
        <Meter ratio={0.96} color="var(--accent-green)" />
      </Row>
      <Row label="Below the 95% line">
        <Meter ratio={0.9} color="var(--accent-yellow)" />
      </Row>
      <Row label="Nothing succeeded">
        <Meter ratio={0} color="var(--accent-yellow)" />
      </Row>
    </div>
  ),
};

export const Scale: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Row label="Stable (72.8)">
        <Gauge ratio={0.728} color="var(--accent-green)" />
      </Row>
      <Row label="Mild drift (58.1)">
        <Gauge ratio={0.581} color="var(--accent-yellow)" />
      </Row>
      <Row label="Moderate drift (52.4)">
        <Gauge ratio={0.524} color="var(--accent-red)" />
      </Row>
      <Row label="Severe drift (41.0)">
        <Gauge ratio={0.41} color="var(--accent-purple)" />
      </Row>
    </div>
  ),
};

export const Distribution: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Row label="44 runs, seconds to hours">
        <DistributionStrip
          values={[
            420, 510, 640, 700, 720, 810, 880, 950, 1100, 1200, 1250, 1400, 1500, 1600, 1800, 2100,
            2400, 2800, 3200, 4100, 5200, 6400, 8800, 12000, 19000, 34000, 61000, 180000, 900000,
          ]}
        />
      </Row>
      <Row label="Every run the same length">
        <DistributionStrip values={[1200, 1200, 1200, 1200]} />
      </Row>
      <Row label="Nothing finished">
        <DistributionStrip values={[]} />
      </Row>
    </div>
  ),
};
