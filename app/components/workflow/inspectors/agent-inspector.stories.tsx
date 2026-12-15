import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowAgentLinkedInspectorPanel } from "./agent-inspector";
import { noop, STORY_AGENT, STORY_EDGES, STORY_LIBRARY, STORY_TRIGGER } from "./inspector-story-fixtures";

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[380px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

const meta = {
  title: "Features/Workflow/Inspectors/AgentInspector",
  component: WorkflowAgentLinkedInspectorPanel,
  decorators: [
    (Story) => (
      <Drawer>
        <Story />
      </Drawer>
    ),
  ],
  args: {
    libraryName: "Support Triage",
    libraryOptions: STORY_LIBRARY,
    integrationOptions: [],
    toolAgent: null,
    nodeInput: "",
    outputFormat: "3 bullet points, markdown",
    onPatchOverrides: noop,
    agentId: STORY_AGENT.id,
    edges: STORY_EDGES,
    triggers: [STORY_TRIGGER],
    agents: [STORY_AGENT],
    onPatchEmbeddedTriggerDefinition: noop,
    onRemoveEmbeddedTriggerDefinition: noop,
    onAssignFromLibrary: noop,
  },
} satisfies Meta<typeof WorkflowAgentLinkedInspectorPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** An agent node linked to a library agent, with an output format set. */
export const Agent: Story = {};

/** A tool-agent node: one tool on, one off, and one whose provider is not connected. */
export const AgentWithTools: Story = {
  args: {
    libraryName: "Inbox Assistant",
    outputFormat: "",
    toolAgent: {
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
    },
    enabledToolIds: ["gmail.send_email"],
    connectedProviders: new Set(["google"]),
  },
};
