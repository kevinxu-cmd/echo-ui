import type { Meta, StoryObj } from "@storybook/react-vite";

import type { RunTab } from "~/hooks/use-run-tabs";
import type { WorkflowDefinition } from "~/lib/workflows.mappers";
import { RunScreen } from "./run-screen";

const RUN_ID = "3f2a09c1-aaaa-bbbb-cccc-dddddddddddd";
const VERSION_ID = "ver-3";

const DEFINITION = {
  nodes: [
    { id: "t1", type: "trigger", config: { trigger_type: "manual" }, edges: ["a1"] },
    { id: "a1", type: "agent", config: {}, edges: [] },
  ],
} as unknown as WorkflowDefinition;

/** A tab whose run detail has not arrived yet. */
const LOADING_TAB: RunTab = {
  runId: RUN_ID,
  detail: null,
  steps: [],
  status: "running",
  runError: null,
  streaming: true,
  loadFailed: false,
  streamNotes: [],
};

const meta = {
  title: "Features/Workflow/RunScreen",
  component: RunScreen,
  decorators: [
    (Story) => (
      <div className="relative flex h-[720px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)]">
        <Story />
      </div>
    ),
  ],
  args: {
    tabs: [LOADING_TAB],
    activeRunId: RUN_ID,
    activeTab: LOADING_TAB,
    onActivateRun: () => {},
    onCloseRun: () => {},
    onOpenRun: () => {},
    pickerRecent: [],
    pickerEmptyCopy: "No runs yet.",
    versionsById: new Map([[VERSION_ID, DEFINITION]]),
    graphVersionId: VERSION_ID,
    runVersionLabel: "v3",
    agentLabels: {},
    onTestWorkflow: () => {},
    testDisabled: false,
    testDisabledReason: null,
    approvalCanDecide: false,
    approvalBusy: false,
    onApprovalDecision: () => {},
    onApprovalRerun: () => {},
  },
} satisfies Meta<typeof RunScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The run was just opened: the map slot and the overview hold bones until the detail lands. */
export const Loading: Story = {};

/** A finished run whose detail has landed. */
const LOADED_TAB: RunTab = {
  ...LOADING_TAB,
  detail: {
    id: RUN_ID,
    workflowId: "wf-1",
    runNumber: 12,
    workflowName: "Support triage",
    versionId: VERSION_ID,
    versionNumber: 3,
    sourceDraftId: null,
    sourceDraftVersionId: null,
    status: "succeeded",
    triggerType: "manual",
    input: null,
    output: null,
    error: null,
    runError: null,
    durationMs: 4_200,
    totalTokens: null,
    totalCost: null,
    createdBy: "user-1",
    createdByName: "Ada Lovelace",
    createdAt: Date.UTC(2026, 9, 20, 9, 30),
    startedAt: null,
    completedAt: null,
    steps: [],
    events: [],
    actions: [],
  },
  status: "succeeded",
  streaming: false,
};

/** No run open and nothing built yet: the last-resort empty state with the Run front door. */
export const NoSteps: Story = {
  args: { tabs: [], activeRunId: null, activeTab: null, versionsById: new Map(), graphVersionId: null },
};

/** The run could not be loaded (deleted, or no access): the map slot and the overview both say so. */
export const LoadFailed: Story = {
  args: (() => {
    const tab: RunTab = { ...LOADING_TAB, streaming: false, loadFailed: true };
    return { tabs: [tab], activeTab: tab };
  })(),
};

/** The run's own version is not loaded, so the map draws another one and warns that states may not line up. */
export const FallbackNotice: Story = {
  args: {
    tabs: [LOADED_TAB],
    activeTab: LOADED_TAB,
    versionsById: new Map(),
    fallbackGraph: { definition: DEFINITION, label: "the current draft" },
  },
};

/** The run's version is gone and there is nothing to fall back on. */
export const MissingVersion: Story = {
  args: { tabs: [LOADED_TAB], activeTab: LOADED_TAB, versionsById: new Map() },
};
