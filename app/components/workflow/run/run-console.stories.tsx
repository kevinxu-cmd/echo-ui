import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { StreamNote } from "~/hooks/use-run-tabs";
import { RunConsole } from "./run-console";
import { T0, detail, step } from "./run-story-fixtures";

const STEPS = [
  step({ id: "s1", nodeId: "triage", nodeType: "agent", agentName: "Support Triage", status: "succeeded", startedAt: T0, completedAt: T0 + 1_800, durationMs: 1_800, outputData: "Refund fits policy: under $200, 12 days old." }),
  step({ id: "s2", nodeId: "review", startedAt: T0 + 1_800 }),
];

const NOTES: StreamNote[] = [
  { id: "n1", ts: T0, kind: "run", level: "info", text: "Run started by Org Admin." },
  { id: "n2", ts: T0 + 1_900, kind: "governance", level: "warn", text: "Paused for approval: refunds need a person over $100." },
];

function Console() {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <RunConsole
      detail={detail({ status: "waiting", steps: STEPS })}
      steps={STEPS}
      status="waiting"
      streamNotes={NOTES}
      nodeNames={new Map([["triage", "Support Triage"], ["review", "Approve refund"]])}
      onSelectNode={() => {}}
      collapsed={collapsed}
      onToggleCollapsed={() => setCollapsed((c) => !c)}
    />
  );
}

const meta = {
  title: "Features/Workflow/Run/RunConsole",
  decorators: [
    (Story) => (
      <div className="flex h-[360px] w-[880px] flex-col justify-end">
        <Story />
      </div>
    ),
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The run's log under the canvas: each step as it ran, and notes from the run itself. */
export const Default: Story = { render: () => <Console /> };
