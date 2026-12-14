import { useState } from "react";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";

import { EditorModeSwitch } from "~/components/workflow/editor-mode-switch";
import { WorkflowAgentLinkedInspectorPanel } from "~/components/workflow/inspectors/agent-inspector";
import { RunNodeInspector } from "~/components/workflow/run/run-node-inspector";
import { RunOverviewPanel } from "~/components/workflow/run/run-overview-panel";
import type { RunDetail, RunStepDetail } from "~/lib/workflows.mappers";

import { WORKFLOW_DRAWER_BOUNDARY_ATTR, WorkflowEditorPanel } from "./editor-panel";

const T0 = new Date(2026, 9, 21, 9, 14, 3).getTime();

function step(over: Partial<RunStepDetail> = {}): RunStepDetail {
  return {
    id: "step-2",
    nodeId: "drafter",
    nodeType: "agent",
    agentId: "agent-1",
    agentName: "Booking Advice Drafter",
    status: "succeeded",
    inputData: "Draft booking advice for the attached confirmation: MSC Aurora, POL Kaohsiung, POD Rotterdam, 2x40HC.",
    outputData:
      "Booking advice\n\nVessel: MSC Aurora V.214W\nCut-off: Oct 24, 17:00\nContainers: 2x40HC\n\nPlease confirm the shipper's VGM by Oct 23.",
    model: "claude-sonnet-5",
    routedTo: null,
    loopIndex: null,
    attempt: 1,
    error: null,
    tokenUsage: { promptTokens: 1840, completionTokens: 412 },
    cost: 0.0187,
    driftScore: null,
    driftFsmState: null,
    startedAt: T0 + 400,
    completedAt: T0 + 6600,
    durationMs: 6200,
    ...over,
  };
}

const STEPS = [step({ id: "step-1", nodeId: "trigger", nodeType: "trigger", agentName: null, durationMs: 120 }), step()];

const DETAIL: RunDetail = {
  id: "run-1",
  workflowId: "wf-1",
  workflowName: "Booking advice",
  runNumber: 12,
  versionId: "v-3",
  versionNumber: 3,
  sourceDraftId: null,
  sourceDraftVersionId: null,
  status: "failed",
  triggerType: "manual",
  input: { confirmation: "MSC Aurora booking confirmation" },
  output: null,
  error: "Upload file timed out",
  runError: { type: "TimeoutError", message: "Upload file timed out after 30 minutes.", sourceNodeId: "upload" },
  durationMs: 1_806_400,
  totalTokens: 2252,
  totalCost: 0.0187,
  createdBy: "user-1",
  createdByName: "Org Admin",
  createdAt: T0,
  startedAt: T0 + 200,
  completedAt: T0 + 1_806_600,
  steps: STEPS,
  events: [],
  actions: [],
};

/**
 * The drawer's containing block, as `api.workflow-editor.tsx` builds it: a
 * positioned wrapper whose header carries the mode switch, marked as the
 * boundary the drawer may not be dragged over.
 */
const withEditorFrame: Decorator = (Story) => (
  <div className="relative flex h-[760px] w-full flex-col gap-[4px] overflow-hidden rounded-[12px] bg-[var(--bg-secondary)]">
    <div className="relative flex h-12 shrink-0 items-center rounded-lg border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3">
      <span className="text-body text-[var(--text-primary)]">Booking advice</span>
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" {...{ [WORKFLOW_DRAWER_BOUNDARY_ATTR]: "" }}>
        <EditorModeSwitch mode="run" onModeChange={() => {}} hasDraft />
      </div>
    </div>
    <div className="flex-1 rounded-lg bg-[var(--bg-primary)]" />
    <Story />
  </div>
);

const meta = {
  title: "Features/Workflow/EditorPanel",
  decorators: [withEditorFrame],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Hover a section for its reorder handle; click a title to fold it; drag the left edge to widen. */
export const RunOverview: Story = {
  render: () => (
    <WorkflowEditorPanel
      open
      onCollapse={() => {}}
      headerActions={null}
      title="Run 12"
      inspector={null}
      onBackToOverview={() => {}}
      overview={
        <RunOverviewPanel
          detail={DETAIL}
          steps={STEPS}
          status="failed"
          runError={DETAIL.runError}
          streaming={false}
          onSelectNode={() => {}}
          approval={null}
          versionLabel="v3"
        />
      }
    />
  ),
};

export const RunNode: Story = {
  render: () => (
    <WorkflowEditorPanel
      open
      onCollapse={() => {}}
      headerActions={null}
      title="Run 12"
      onBackToOverview={() => {}}
      overview={null}
      inspector={{
        title: "Booking Advice Drafter",
        kindLabel: "Agent",
        content: (
          <RunNodeInspector
            runId="run-1"
            nodeId="drafter"
            nodeLabel="Booking Advice Drafter"
            nodeType="agent"
            agentName="Booking Advice Drafter"
            executions={[STEPS[1]]}
            dataFlow={{
              upstream: [{ id: "trigger", label: "Manual", executed: true }],
              downstream: [{ id: "upload", label: "Upload file", executed: false }],
            }}
          />
        ),
      }}
    />
  ),
};

/** The editor's agent node: Input and Output format are the same field card the Run panel shows. */
export const AgentNode: Story = {
  render: function Render() {
    const [input, setInput] = useState(STEPS[1].inputData ?? "");
    const [outputFormat, setOutputFormat] = useState("Plain text, no markdown.\nLine 1: vessel and voyage.\nThen the cut-off, containers and any action for the shipper.");
    return (
      <WorkflowEditorPanel
        open
        onCollapse={() => {}}
        headerActions={null}
        title="Booking advice"
        onBackToOverview={() => {}}
        overview={null}
        inspector={{
          title: "Booking Advice Drafter",
          kindLabel: "Agent",
          content: (
            <WorkflowAgentLinkedInspectorPanel
              libraryName="Booking Advice Drafter"
              libraryOptions={[]}
              integrationOptions={[]}
              toolAgent={null}
              nodeInput={input}
              outputFormat={outputFormat}
              onPatchOverrides={(patch) => {
                if (patch.input !== undefined) setInput(patch.input);
                if (patch.outputFormat !== undefined) setOutputFormat(patch.outputFormat);
              }}
              agentId="drafter"
              edges={[{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "drafter" }]}
              triggers={[{ id: "t1", x: 0, y: 0, definitions: [] }]}
              agents={[{ id: "drafter", x: 240, y: 0, assigned: true, libraryName: "Booking Advice Drafter" }]}
              onPatchEmbeddedTriggerDefinition={() => {}}
              onRemoveEmbeddedTriggerDefinition={() => {}}
              onAssignFromLibrary={() => {}}
            />
          ),
        }}
      />
    );
  },
};
