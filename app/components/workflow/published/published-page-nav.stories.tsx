import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import type { WorkflowPublishedTab } from "../published-tab";
import { PublishedPageNav } from "./published-page-nav";

const meta = {
  title: "Features/Workflow/PublishedPageNav",
  component: PublishedPageNav,
  args: {
    pages: [
      { id: "overview", label: "Overview", sub: "what it does" },
      { id: "graph", label: "Graph", sub: "9 nodes" },
      { id: "runs", label: "Runs", sub: "1,284" },
    ],
    activeTab: "overview",
    onTabChange: () => {},
  },
  argTypes: {
    activeTab: { control: "inline-radio", options: ["overview", "graph", "runs"] },
    pages: { control: false },
    onTabChange: { control: false },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[760px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PublishedPageNav>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The pages of a published workflow: Overview, Graph, and Runs. Each shows a
 * preview of what it holds, such as the number of nodes in the graph or of
 * runs so far. Click a page to open it.
 */
export const Default: Story = {
  render: function PageNav() {
    const [tab, setTab] = useState<WorkflowPublishedTab>("overview");
    return (
      <PublishedPageNav
        pages={[
          { id: "overview", label: "Overview", sub: "what it does" },
          { id: "graph", label: "Graph", sub: "9 nodes" },
          { id: "runs", label: "Runs", sub: "1,284" },
        ]}
        activeTab={tab}
        onTabChange={setTab}
      />
    );
  },
};

/**
 * A community workflow, built by someone else, has no Runs page: you can read
 * it and import it to your library, but not run it.
 */
export const CommunityWorkflow: Story = {
  name: "Community workflow",
  args: {
    pages: [
      { id: "overview", label: "Overview", sub: "what it does" },
      { id: "graph", label: "Graph", sub: "9 nodes" },
    ],
    activeTab: "graph",
  },
};

/** Without preview values, each page shows only its name. */
export const NoSubValues: Story = {
  name: "Without previews",
  args: {
    pages: [
      { id: "overview", label: "Overview", sub: null },
      { id: "graph", label: "Graph", sub: null },
      { id: "runs", label: "Runs", sub: null },
    ],
    activeTab: "graph",
  },
};

// Each page active in turn, for comparing the three states side by side in
// Storybook. The docs reach them from Default by clicking.
export const EveryTab: Story = {
  tags: ["!docs"],
  render: (args) => (
    <div className="flex flex-col gap-3">
      {args.pages.map((page) => (
        <PublishedPageNav key={page.id} {...args} activeTab={page.id} />
      ))}
    </div>
  ),
};
