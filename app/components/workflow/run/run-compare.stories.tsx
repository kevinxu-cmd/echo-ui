import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { CompareRunInput } from "./run-compare-logic";
import { RunCompare } from "./run-compare";
import { T0, detail, step } from "./run-story-fixtures";

function input(runId: string, runNumber: number, failed: boolean): CompareRunInput {
  const steps = [
    step({ id: `${runId}-1`, nodeId: "triage", nodeType: "agent", agentName: "Support Triage", status: "succeeded", durationMs: failed ? 2_900 : 1_800, startedAt: T0, completedAt: T0 + 1_800 }),
    step({
      id: `${runId}-2`,
      nodeId: "billing",
      nodeType: "agent",
      agentName: "Billing Assistant",
      status: failed ? "failed" : "succeeded",
      error: failed ? "The model timed out after 60 seconds." : null,
      durationMs: failed ? 60_000 : 2_400,
      startedAt: T0 + 1_800,
      completedAt: T0 + 4_200,
    }),
  ];
  return {
    runId,
    detail: detail({ id: runId, runNumber, status: failed ? "failed" : "succeeded", steps }),
    steps,
    status: failed ? "failed" : "succeeded",
    runError: null,
  };
}

const RUNS = { "run-11": input("run-11", 11, true), "run-12": input("run-12", 12, false) };

function Compare() {
  const [baseline, setBaseline] = useState<keyof typeof RUNS>("run-11");
  const [against, setAgainst] = useState<keyof typeof RUNS>("run-12");
  return (
    <RunCompare
      options={[
        { runId: "run-11", label: "Run #11" },
        { runId: "run-12", label: "Run #12" },
      ]}
      baseline={RUNS[baseline]}
      against={RUNS[against]}
      onBaselineChange={(id) => setBaseline(id as keyof typeof RUNS)}
      onAgainstChange={(id) => setAgainst(id as keyof typeof RUNS)}
      versionLabels={{ "run-11": "v2", "run-12": "v3" }}
    />
  );
}

const meta = {
  title: "Features/Workflow/Run/RunCompare",
  decorators: [
    (Story) => (
      <div className="w-[720px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Two runs side by side, step by step: status, time, and what changed between versions. */
export const Default: Story = { render: () => <Compare /> };
