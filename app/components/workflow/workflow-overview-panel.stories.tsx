import { useState } from "react";
import { Bot, UserCheck, Zap } from "lucide-react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { run } from "~/components/audit-logs/overview/overview-story-fixtures";
import { WorkflowOverviewPanel, type OverviewNodeVisual, type WorkflowOverviewPanelProps } from "./workflow-overview-panel";
import { orderNodesForOverview, primaryTriggerSummary, type OverviewNode } from "./workflow-overview-logic";
import { STORY_GRAPH } from "./workflow-story-fixtures";

function visuals(node: OverviewNode): OverviewNodeVisual {
  if (node.kind === "trigger") return { title: "Schedule", subtitle: "Mon, Wed, Fri at 9:00 AM", icon: <Zap className="size-4" aria-hidden /> };
  if (node.kind === "agent") return { title: node.node.libraryName ?? "Agent", subtitle: "Agent", icon: <Bot className="size-4" aria-hidden /> };
  return { title: "Approval", subtitle: "A person decides", icon: <UserCheck className="size-4" aria-hidden /> };
}

function props(readOnly: boolean): WorkflowOverviewPanelProps {
  return {
    identity: {
      name: "Refund triage",
      onNameChange: () => {},
      description: "Sorts refund requests by policy and asks a person about the rest.",
      onDescriptionChange: () => {},
      readOnly,
      placeholder: "Untitled workflow",
      iconName: "Receipt",
      iconColor: "#2563eb",
      onIconChange: () => {},
      onIconColorChange: () => {},
    },
    sharing: {
      visibility: "team_level",
      selectedTeamIds: ["support"],
      membershipTeams: [
        { teamId: "support", name: "Support" },
        { teamId: "finance", name: "Finance" },
      ],
      isOrgAdmin: true,
      onVisibilityChange: readOnly ? undefined : () => {},
    },
    endpoint: { runsUrl: null, webhookUrl: null, hasWebhookToken: false },
    start: {
      primary: primaryTriggerSummary(STORY_GRAPH.triggers),
      unconfigured: null,
      active: true,
      onOpenTrigger: () => {},
      onAddTrigger: () => {},
    },
    lastRun: {
      run: run({ id: "run-12", workflowId: "wf-1", workflowName: "Refund triage", runNumber: 12, nodeCount: 4, succeededCount: 4 }),
      onViewTrace: () => {},
    },
    nodes: { items: orderNodesForOverview(STORY_GRAPH), visuals, onFocusNode: () => {} },
    tools: [
      { provider: "gmail", connected: true },
      { provider: "slack", connected: false },
    ],
  };
}

function Editable() {
  const base = props(false);
  const [name, setName] = useState(base.identity.name);
  const [description, setDescription] = useState(base.identity.description);
  return (
    <WorkflowOverviewPanel
      {...base}
      identity={{ ...base.identity, name, onNameChange: setName, description, onDescriptionChange: setDescription }}
    />
  );
}

const meta = {
  title: "Features/Workflow/WorkflowOverviewPanel",
  component: WorkflowOverviewPanel,
  args: props(true),
  decorators: [
    (Story) => (
      <div className="w-[380px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowOverviewPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A draft's overview: name and icon, who can see it, how it starts, its last run, its steps, and the apps it uses. */
export const Draft: Story = { render: () => <Editable /> };

/** A version being viewed, read-only. */
export const ReadOnly: Story = {};
