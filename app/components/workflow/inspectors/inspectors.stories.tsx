import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bot } from "lucide-react";

import type { CanvasAgent, CanvasTrigger, WorkflowLibraryAgentOption } from "~/components/workflow/canvas-model";
import { WorkflowAgentLinkedInspectorPanel } from "./agent-inspector";
import { WorkflowFileUploadInspectorPanel } from "./file-upload-inspector";
import { WorkflowTriggerInspectorPanel } from "./trigger-inspector";

/**
 * The right-hand editor drawer's node inspectors, each at the drawer's width.
 * One story per node kind; the trigger holds a webhook, a schedule and an
 * event so every field kind it can show is on screen.
 */

const TRIGGER: CanvasTrigger = {
  id: "t1",
  x: 0,
  y: 0,
  configured: true,
  definitions: [
    { id: "d-webhook", triggerAddKind: "webhook" },
    {
      id: "d-schedule",
      triggerAddKind: "schedule",
      scheduleTimeLocal: "09:00",
      scheduleRepeat: "weekly",
      scheduleWeekdays: [1, 3, 5],
      scheduleTimezone: "Europe/London",
    },
    { id: "d-event", triggerAddKind: "event", eventProvider: "github", eventName: "issue_opened" },
  ],
};

const AGENT: CanvasAgent = { id: "a1", x: 240, y: 0, assigned: true, libraryName: "Support Triage" };

const LIBRARY: WorkflowLibraryAgentOption[] = [
  {
    id: "agent-1",
    label: "Support Triage",
    description: "Sorts refund requests by policy",
    detail: "Reads each request, checks the order against the refund policy, and drafts a reply.",
    Icon: Bot,
  },
];

const noop = () => {};

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[380px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

const meta = {
  title: "Features/Workflow/Inspectors",
  component: WorkflowTriggerInspectorPanel,
  decorators: [(Story) => <Drawer><Story /></Drawer>],
  args: {
    triggers: [TRIGGER],
    selectedTriggerId: TRIGGER.id,
    selectedDefinitionId: "d-webhook",
    onSelectTrigger: noop,
    onAddDefinition: noop,
    onRemoveTriggerEntry: noop,
    onPatchNode: noop,
    onPatchDefinition: noop,
    edges: [{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" }],
    agents: [AGENT],
    agentPickerOptions: LIBRARY,
    onFocusConnectedNode: noop,
  },
} satisfies Meta<typeof WorkflowTriggerInspectorPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Trigger: Story = {};

export const Agent: Story = {
  render: () => (
    <WorkflowAgentLinkedInspectorPanel
      libraryName="Support Triage"
      libraryOptions={LIBRARY}
      integrationOptions={[]}
      toolAgent={null}
      nodeInput=""
      outputFormat="3 bullet points, markdown"
      onPatchOverrides={noop}
      agentId={AGENT.id}
      edges={[{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" }]}
      triggers={[TRIGGER]}
      agents={[AGENT]}
      onPatchEmbeddedTriggerDefinition={noop}
      onRemoveEmbeddedTriggerDefinition={noop}
      onAssignFromLibrary={noop}
    />
  ),
};

/** A tool-agent node: one tool on, one off, and one whose provider is not connected. */
export const AgentWithTools: Story = {
  render: () => (
    <WorkflowAgentLinkedInspectorPanel
      libraryName="Inbox Assistant"
      libraryOptions={LIBRARY}
      integrationOptions={[]}
      toolAgent={{
        id: "tool-agent-1",
        name: "Inbox Assistant",
        slug: "inbox-assistant",
        builtIn: true,
        iconName: null,
        description: "Reads and sends mail.",
        systemPrompt: "",
        toolIds: ["gmail.send_email", "gmail.search", "slack.post_message"],
        providers: ["google", "slack"],
        actions: [
          { id: "gmail.send_email", name: "Send email", description: "Send a message", connectionKey: "google" },
          { id: "gmail.search", name: "Search mail", description: "Find messages", connectionKey: "google" },
          { id: "slack.post_message", name: "Post message", description: "Post to a channel", connectionKey: "slack" },
        ],
        connected: false,
      }}
      enabledToolIds={["gmail.send_email"]}
      connectedProviders={new Set(["google"])}
      nodeInput=""
      outputFormat=""
      onPatchOverrides={noop}
      agentId={AGENT.id}
      edges={[{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" }]}
      triggers={[TRIGGER]}
      agents={[AGENT]}
      onPatchEmbeddedTriggerDefinition={noop}
      onRemoveEmbeddedTriggerDefinition={noop}
      onAssignFromLibrary={noop}
    />
  ),
};

export const FileDownload: Story = {
  render: () => (
    <WorkflowFileUploadInspectorPanel
      nodeId="f1"
      download
      prompt="Save the signed contract to the Legal folder."
      onPromptChange={noop}
    />
  ),
};
