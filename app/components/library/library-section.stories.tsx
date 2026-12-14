import type { Meta, StoryObj } from "@storybook/react-vite";
import { Building2, Globe } from "lucide-react";

import { AgentCard, type AgentCardProps } from "~/components/agent/agent-card";
import { LibrarySection } from "./library-section";

type Agent = AgentCardProps & { id: string };

const AGENTS: Agent[] = [
  {
    id: "contract-reviewer",
    name: "Contract reviewer",
    blurb: "Flags non-standard indemnity and liability clauses.",
    iconName: "Scale",
    color: "#0d9488",
    tags: ["Legal"],
    publisher: "Jordan Reyes",
    publishedOn: "Jul 13",
    runs: "128 runs",
  },
  {
    id: "renewal-forecaster",
    name: "Renewal forecaster",
    blurb: "Scores open renewals by churn risk.",
    iconName: "TrendingUp",
    color: "#2563eb",
    tags: ["Sales"],
    publisher: "Sam Ortega",
    publishedOn: "Jul 2",
    runs: "1,204 runs",
  },
  {
    id: "policy-explainer",
    name: "Policy explainer",
    blurb: "Answers HR policy questions with the source paragraph.",
    iconName: "Landmark",
    color: "#d97706",
    tags: ["People"],
    publisher: "Theo Marsh",
    publishedOn: "Jun 11",
    runs: "342 runs",
  },
  {
    id: "campaign-briefs",
    name: "Campaign briefs",
    blurb: "Turns positioning into a channel-by-channel brief.",
    iconName: "Megaphone",
    color: "#db2777",
    tags: ["Marketing"],
    publisher: "Sam Ortega",
    publishedOn: "Jun 24",
    runs: "56 runs",
  },
  {
    id: "triage-assistant",
    name: "Triage assistant",
    blurb: "Routes inbound support threads to the right rotation.",
    iconName: "Stethoscope",
    color: "#16a34a",
    tags: ["Support"],
    publisher: "Theo Marsh",
    publishedOn: "May 30",
    runs: "231 runs",
  },
  {
    id: "invoice-matcher",
    name: "Invoice matcher",
    blurb: "Matches invoices to purchase orders and flags gaps.",
    iconName: "Receipt",
    color: "#7c3aed",
    tags: ["Finance"],
    publisher: "Sam Ortega",
    publishedOn: "May 21",
    runs: "875 runs",
  },
  {
    id: "release-notes-drafter",
    name: "Release notes drafter",
    blurb: "Drafts release notes from the week's merged changes.",
    iconName: "GitPullRequest",
    color: "#0891b2",
    tags: ["Engineering"],
    publisher: "Dana Whitfield",
    publishedOn: "May 9",
    runs: "64 runs",
  },
];

const meta = {
  title: "Features/Library/LibrarySection",
  component: LibrarySection<Agent>,
  args: {
    id: "agent-library-org",
    icon: Building2,
    title: "Organization",
    items: AGENTS,
    renderCard: (agent) => <AgentCard key={agent.id} {...agent} />,
    onViewAll: () => {},
    limit: 3,
  },
  argTypes: {
    icon: { control: false },
    items: { control: false },
    renderCard: { control: false },
    onViewAll: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[980px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof LibrarySection<Agent>>;
export default meta;

type Story = StoryObj<typeof meta>;

// The workbench's controls story. The docs show each state below with its own
// code. The first uses six cards, which fill whole rows at both the docs' three
// columns and the thumbnail's two; the rest use three to stay one row tall.
export const Playground: Story = { tags: ["!docs"] };

/**
 * The section shows the first `limit` cards, six here, and its count and View
 * all button cover the rest.
 */
export const MoreThanFit: Story = {
  name: "More items than fit",
  render: () => (
    <LibrarySection
      id="agent-library-org"
      icon={Building2}
      title="Organization"
      items={AGENTS}
      limit={6}
      renderCard={(agent) => <AgentCard key={agent.id} {...agent} />}
      onViewAll={() => {}}
    />
  ),
};

/** When every item fits within `limit`, the section has no View all button. */
export const AllFit: Story = {
  name: "Every item fits",
  render: () => (
    <LibrarySection
      id="agent-library-org"
      icon={Building2}
      title="Organization"
      items={AGENTS.slice(0, 3)}
      limit={3}
      renderCard={(agent) => <AgentCard key={agent.id} {...agent} />}
      onViewAll={() => {}}
    />
  ),
};

/**
 * When the items are only the first page of a larger set, as in the Community
 * section, pass `total` so the count covers the whole set.
 */
export const Total: Story = {
  name: "Count of a larger set",
  render: () => (
    <LibrarySection
      id="agent-library-community"
      icon={Globe}
      title="Community"
      items={AGENTS.slice(0, 3)}
      total={137}
      limit={3}
      renderCard={(agent) => <AgentCard key={agent.id} {...agent} />}
      onViewAll={() => {}}
    />
  ),
};

/**
 * With `hasMore`, for a count that covers only the items loaded so far, the
 * count reads with a plus, and View all shows even though every loaded item
 * fits.
 */
export const HasMore: Story = {
  name: "More still to load",
  render: () => (
    <LibrarySection
      id="agent-library-community"
      icon={Globe}
      title="Community"
      items={AGENTS.slice(0, 3)}
      hasMore
      limit={3}
      renderCard={(agent) => <AgentCard key={agent.id} {...agent} />}
      onViewAll={() => {}}
    />
  ),
};

/**
 * With no items, the section shows `emptyLabel` in a dashed box that holds the
 * height of two rows of cards, so the page does not jump when items arrive.
 */
export const Empty: Story = {
  render: () => (
    <LibrarySection
      id="agent-library-org"
      icon={Building2}
      title="Organization"
      items={[]}
      emptyLabel="Nothing published in your organization yet."
      renderCard={(agent: Agent) => <AgentCard key={agent.id} {...agent} />}
      onViewAll={() => {}}
    />
  ),
};
