import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { WorkflowPublishedTab } from "../published-tab";
import { ConnectorTile, PublishedIdentity } from "./published-identity";
import { PublishedPageNav } from "./published-page-nav";

const meta = {
  title: "Features/Workflow/PublishedIdentity",
  component: PublishedIdentity,
  args: {
    name: "Vendor contract intake",
    iconName: "Scale",
    connectors: [
      { id: "c1", iconSlug: "google_drive", label: "Google Drive", writes: false },
      { id: "c2", iconSlug: "slack", label: "Slack", writes: true },
      { id: "c3", iconSlug: "notion", label: "Notion", writes: true },
      { id: "c4", iconSlug: "web_research", label: "Web Research", writes: false },
    ],
  },
  argTypes: { connectors: { control: false } },
  decorators: [
    (Story) => (
      <div className="max-w-[760px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PublishedIdentity>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The top of a published workflow's page: its icon and name, and
 * a tile for each connector it uses. Hover a tile to read the connector's
 * name. Slack and Notion are orange because the workflow can change things in
 * them, not only read.
 */
export const Default: Story = {};

/** Without a chosen icon, the row shows the standard workflow icon. */
export const NoIcon: Story = {
  name: "Without an icon",
  args: { iconName: null },
};

/** A workflow that uses no connectors shows no tiles. */
export const NoConnectors: Story = {
  name: "Without connectors",
  args: { connectors: [] },
};

/**
 * `ConnectorTile` on its own: one tile per connector. A connector the workflow
 * can write to is orange, and its label says so.
 */
export const ConnectorTiles: Story = {
  name: "Connector tiles",
  render: () => (
    <div className="flex items-center gap-1.5">
      <ConnectorTile connector={{ id: "c1", iconSlug: "google_drive", label: "Google Drive", writes: false }} />
      <ConnectorTile connector={{ id: "c2", iconSlug: "slack", label: "Slack", writes: true }} />
    </div>
  ),
};

/** The identity row above the page nav, as a published workflow's page shows them. */
export const WithPageNav: Story = {
  name: "Above the page nav",
  render: function PublishedHeader() {
    const [tab, setTab] = useState<WorkflowPublishedTab>("overview");
    return (
      <div className="flex flex-col gap-1">
        <PublishedIdentity
          name="Vendor contract intake"
          iconName="Scale"
          connectors={[
            { id: "c1", iconSlug: "google_drive", label: "Google Drive", writes: false },
            { id: "c2", iconSlug: "slack", label: "Slack", writes: true },
          ]}
        />
        <PublishedPageNav
          pages={[
            { id: "overview", label: "Overview", sub: "what it does" },
            { id: "graph", label: "Graph", sub: "9 nodes" },
            { id: "runs", label: "Runs", sub: "1,284" },
          ]}
          activeTab={tab}
          onTabChange={setTab}
        />
      </div>
    );
  },
};
