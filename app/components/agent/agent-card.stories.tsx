import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check, Ellipsis } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { AgentCard } from "./agent-card";

const meta = {
  title: "Features/Agent/AgentCard",
  component: AgentCard,
  // The width of a card in the Agent Library's grid.
  decorators: [
    (Story) => (
      <div className="w-[288px]">
        <Story />
      </div>
    ),
  ],
  args: {
    name: "Contract reviewer",
    blurb:
      "Reads inbound vendor contracts, flags non-standard indemnity and liability clauses, and drafts the redline comment for legal to approve.",
    iconName: "Scale",
    color: "#0d9488",
    tags: ["Legal", "Procurement"],
    publisher: "Legal Ops",
    publishedOn: "Jul 13",
    runs: "1,284 runs",
  },
  argTypes: {
    overlay: { control: false },
    headerTrailing: { control: false },
    connectorProviders: { control: "object" },
  },
} satisfies Meta<typeof AgentCard>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A chat agent, as its card appears in the Agent Library. */
export const Default: Story = {};

/**
 * An agent tagged `tool` is a tool agent. It gets the tool banner, and its
 * badge shows the logo of the product it works in instead of an icon. The
 * logos after its name are the products its tools connect to.
 */
export const ToolAgent: Story = {
  args: {
    name: "Slack triage",
    blurb: "Watches the support channel, summarizes each thread, and routes it to the right on-call rotation.",
    iconName: "slack",
    tags: ["tool", "Support"],
    connectorProviders: ["slack", "jira"],
    publisher: "Platform",
    publishedOn: "Aug 02",
    runs: "5,410 runs",
  },
};

/** An agent whose tools are all built in, such as web search, shows a wrench after its name. */
export const BuiltInTools: Story = {
  name: "Built-in tools",
  args: {
    name: "Market researcher",
    blurb: "Searches the web for a company's recent news and filings, and writes a one-page brief with sources.",
    iconName: "Telescope",
    color: "#7c3aed",
    tags: ["Research"],
    showToolMark: true,
    publisher: "Strategy",
    publishedOn: "Sep 03",
    runs: "96 runs",
  },
};

/** Without tags, a publish date, or a run count, the card leaves each one out. */
export const Sparse: Story = {
  name: "Without tags, date, or runs",
  args: { tags: [], publishedOn: null, runs: null },
};

/**
 * `headerTrailing` holds controls at the right of the banner, such as the
 * actions menu on each card in the Agent Library. Click the menu button to
 * open it.
 */
export const WithActionsMenu: Story = {
  name: "With an actions menu",
  render: () => (
    <AgentCard
      name="Contract reviewer"
      blurb="Reads inbound vendor contracts, flags non-standard indemnity and liability clauses, and drafts the redline comment for legal to approve."
      iconName="Scale"
      color="#0d9488"
      tags={["Legal", "Procurement"]}
      publisher="Legal Ops"
      publishedOn="Jul 13"
      runs="1,284 runs"
      headerTrailing={
        <span className="pointer-events-auto -my-1 -mr-1.5 shrink-0">
          <Menu>
            <MenuTrigger asChild>
              <Button variant="secondary" size="icon" aria-label="Contract reviewer actions" className="size-7">
                <Ellipsis className="size-4" aria-hidden />
              </Button>
            </MenuTrigger>
            <MenuContent align="end">
              <MenuItem>List on Marketplace</MenuItem>
              <MenuItem>Hide</MenuItem>
              <MenuItem destructive>Delete</MenuItem>
            </MenuContent>
          </Menu>
        </span>
      }
    />
  ),
};

/**
 * On a selection surface, such as the chat's agent picker, `selected` keeps
 * the card's hover border on the chosen agent, and the picker adds a check
 * mark to its banner.
 */
export const Selected: Story = {
  args: {
    selected: true,
    headerTrailing: <Check className="size-4 shrink-0 text-[var(--accent-orange)]" strokeWidth={2.4} aria-hidden />,
  },
};

/**
 * Cards in a row line up whatever they hold: the description always takes
 * three lines of space, and the tags and the publisher stay on the bottom
 * rows.
 */
export const Grid: Story = {
  name: "In a grid",
  render: () => (
    <div className="grid w-[588px] max-w-[calc(100vw-3rem)] grid-cols-2 gap-3">
      <AgentCard
        name="Contract reviewer"
        blurb="Reads inbound vendor contracts, flags non-standard indemnity and liability clauses, and drafts the redline comment for legal to approve."
        iconName="Scale"
        color="#0d9488"
        tags={["Legal", "Procurement"]}
        publisher="Legal Ops"
        publishedOn="Jul 13"
        runs="1,284 runs"
      />
      <AgentCard
        name="Renewal forecaster"
        blurb="Scores open renewals by churn risk."
        iconName="TrendingUp"
        color="#2563eb"
        tags={["Finance"]}
        publisher="RevOps"
        publishedOn="Aug 21"
        runs="312 runs"
      />
      <AgentCard
        name="Campaign brief writer"
        blurb="Turns a positioning document into a channel-by-channel campaign brief, keeps to the claims legal has already cleared, and flags any new claim for review before the brief goes out to the agencies."
        iconName="Megaphone"
        color="#db2777"
        tags={["Marketing", "Brand", "Content"]}
        publisher="Growth"
        publishedOn="Aug 02"
        runs="47 runs"
      />
      <AgentCard
        name="Slack triage"
        blurb="Watches the support channel, summarizes each thread, and routes it to the right on-call rotation."
        iconName="slack"
        tags={["tool", "Support"]}
        connectorProviders={["slack", "jira"]}
        publisher="Platform"
        publishedOn="Aug 02"
        runs="5,410 runs"
      />
    </div>
  ),
};
