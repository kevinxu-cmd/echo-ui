import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ellipsis, Pencil, Play, Store } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import type { WorkflowGraphShape } from "./workflow-graph-thumbnail-layout";
import { WorkflowCard } from "./workflow-card";

const SHAPE: WorkflowGraphShape = {
  nodes: [
    { type: "trigger" },
    { type: "agent" },
    { type: "agent" },
    { type: "human" },
    { type: "agent" },
  ],
  edges: [
    [0, 1],
    [0, 2],
    [1, 3],
    [2, 3],
    [3, 4],
  ],
};

// The card shows how long ago a workflow last ran, measured against the clock,
// so these are relative to now to keep the label steady ("Ran 3h").
const HOUR_MS = 60 * 60 * 1000;
const THREE_HOURS_AGO = Date.now() - 3 * HOUR_MS;

const meta = {
  title: "Features/Workflow/WorkflowCard",
  component: WorkflowCard,
  args: {
    name: "Vendor contract intake",
    description:
      "Pulls new contracts from the shared drive, routes each one through legal review, and files the redline back.",
    iconName: "FilePen",
    graphShape: SHAPE,
    triggerKinds: ["webhook"],
    cronExpression: null,
    cronTimezone: null,
    nodeCount: 5,
    connectorProviders: ["google_drive", "slack"],
    status: "idle",
    lastRunAt: THREE_HOURS_AGO,
    runCount: 128,
    publisher: "Legal Ops",
    publishedOn: "Jul 13",
  },
  argTypes: {
    status: { control: "inline-radio", options: ["idle", "running", "waiting", "failed"] },
    overlay: { control: false },
    headerTrailing: { control: false },
    graphShape: { control: false },
  },
  decorators: [
    // A card at about its width in the library's grid. A story that lays out
    // several cards widens the frame with the `frameWidth` parameter.
    (Story, { parameters }) => (
      <div style={{ maxWidth: (parameters.frameWidth as number | undefined) ?? 300 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WorkflowCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A published workflow: its name and the tools it connects to, how it starts
 * and how many steps it has, its current status, a drawing of its shape, its
 * description, and who published it, when it last ran, and how often.
 */
export const Default: Story = {
  render: () => (
    <WorkflowCard
      name="Vendor contract intake"
      description="Pulls new contracts from the shared drive, routes each one through legal review, and files the redline back."
      iconName="FilePen"
      graphShape={SHAPE}
      triggerKinds={["webhook"]}
      cronExpression={null}
      cronTimezone={null}
      nodeCount={5}
      connectorProviders={["google_drive", "slack"]}
      status="idle"
      lastRunAt={THREE_HOURS_AGO}
      runCount={128}
      publisher="Legal Ops"
      publishedOn="Jul 13"
    />
  ),
};

/**
 * A workflow without a description shows "No description". The trigger and
 * step count sit above the description because every workflow has them, so
 * the grid scans the same way either way.
 */
export const NoDescription: Story = {
  name: "Without a description",
  args: { description: "" },
};

/** A scheduled workflow shows when it runs, such as Daily 2:00 AM. Hover it to see the time zone. */
export const Scheduled: Story = {
  name: "On a schedule",
  args: {
    name: "Nightly renewal sweep",
    triggerKinds: ["cron"],
    cronExpression: "0 2 * * *",
    cronTimezone: "Asia/Taipei",
  },
};

/** A workflow with no trigger runs when someone starts it, so it shows Manual. */
export const ManualTrigger: Story = {
  name: "Started manually",
  args: { triggerKinds: [] },
};

/** The status at the right of the trigger and step count shows whether the workflow is idle, running, waiting for someone's approval, or failed. */
export const ActivityStates: Story = {
  name: "Status",
  parameters: { frameWidth: 612 },
  render: (args) => (
    <div className="grid grid-cols-2 gap-3">
      <WorkflowCard {...args} name="Vendor contract intake" status="idle" />
      <WorkflowCard {...args} name="Nightly renewal sweep" status="running" />
      <WorkflowCard {...args} name="Refund approvals" status="waiting" />
      <WorkflowCard {...args} name="Support escalation" status="failed" />
    </div>
  ),
};

/** A workflow that has never run says so, and without an active version to draw, the card leaves out its shape. */
export const NeverRun: Story = {
  name: "Never run",
  args: { lastRunAt: null, runCount: 0, graphShape: null },
};

/** Past three tools, the rest collapse into a count. */
export const ManyConnectors: Story = {
  name: "Many tools",
  args: {
    connectorProviders: ["github", "slack", "notion", "google_drive", "jira", "stripe"],
  },
};

/** The top-right slot holds the card's actions. Click the menu button to open them. */
export const WithRowMenu: Story = {
  name: "With an actions menu",
  // The open menu ends inside the card, so the preview needs no extra height.
  args: {
    headerTrailing: (
      <span className="pointer-events-auto -my-1 -mr-1.5 shrink-0">
        <Menu>
          <MenuTrigger asChild>
            <Button variant="secondary" size="icon" aria-label="Vendor contract intake actions" className="size-7 text-[var(--text-muted)]">
              <Ellipsis className="size-4" strokeWidth={2} aria-hidden />
            </Button>
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem icon={<Play />}>Run</MenuItem>
            <MenuItem icon={<Pencil />}>Edit</MenuItem>
            <MenuItem icon={<Store />}>List on Marketplace</MenuItem>
          </MenuContent>
        </Menu>
      </span>
    ),
  },
};

// Three cards in a grid row, for the Storybook canvas. The docs leave it out:
// it is wider than the docs column, and Status already shows cards side by side.
export const Grid: Story = {
  tags: ["!docs"],
  parameters: { frameWidth: 924 },
  render: (args) => (
    <div className="grid grid-cols-3 gap-3">
      <WorkflowCard {...args} />
      <WorkflowCard
        {...args}
        name="Nightly renewal sweep"
        description=""
        triggerKinds={["cron"]}
        cronExpression="0 2 * * *"
        cronTimezone="Asia/Taipei"
        status="running"
        connectorProviders={["stripe"]}
        nodeCount={3}
        graphShape={{
          nodes: [{ type: "trigger" }, { type: "agent" }, { type: "agent" }],
          edges: [
            [0, 1],
            [1, 2],
          ],
        }}
      />
      <WorkflowCard
        {...args}
        name="Support escalation"
        description="Watches the support inbox and escalates anything that mentions an outage."
        status="failed"
        lastRunAt={Date.now() - 20 * 60 * 1000}
        runCount={4021}
        connectorProviders={["zendesk", "slack", "pagerduty", "github"]}
      />
    </div>
  ),
};
