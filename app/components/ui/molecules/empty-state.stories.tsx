import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListX, ScrollText, SearchX, Workflow } from "lucide-react";

import { Button } from "../atoms/button";
import { EmptyState } from "./empty-state";

const meta = {
  title: "Molecules/EmptyState",
  component: EmptyState,
  args: {
    icon: <Workflow />,
    title: "No workflow runs yet",
    description: "Runs appear here as soon as a workflow is triggered, by hand, on a schedule or by a webhook.",
  },
  argTypes: {
    size: { control: "inline-radio", options: ["default", "compact"] },
    surface: { control: "inline-radio", options: ["none", "card", "dashed"] },
  },
  decorators: [
    (Story) => (
      <div className="w-[640px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EmptyState>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** Replaces results the person filtered away, so it announces itself. */
export const NoMatches: Story = {
  args: {
    role: "status",
    icon: <ListX />,
    title: "No runs match these filters",
    description: "Try widening the date range, or clear the filters to see every run.",
    actions: (
      <Button variant="outline" size="sm">
        Clear filters
      </Button>
    ),
  },
};

/** The default size inside a table frame: what DataTable's `empty` body renders. */
export const InTableFrame: Story = {
  render: (args) => (
    <div className="overflow-hidden rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <div className="flex h-[36px] items-center gap-5 border-b border-solid border-[var(--border-subtle)] px-4 text-small font-medium text-[var(--text-muted)]">
        <span className="flex-1">Session</span>
        <span className="w-[140px]">Status</span>
        <span className="w-[160px]">Updated</span>
      </div>
      <EmptyState {...args} />
    </div>
  ),
  args: { ...NoMatches.args },
};

/** Stands alone on a page, so it carries its own surface. */
export const Card: Story = {
  args: {
    surface: "card",
    icon: <ScrollText />,
    title: "No activity to audit yet",
    description: "Runs and chats appear here as soon as a workflow or an agent has run. Nothing is recorded before that.",
    actions: (
      <>
        <Button variant="outline" size="sm">
          Browse workflows
        </Button>
        <Button variant="outline" size="sm">
          New chat
        </Button>
      </>
    ),
  },
};

export const Compact: Story = {
  args: { size: "compact", surface: "dashed", icon: undefined, title: "No workflow ran in this window.", description: undefined },
};

export const CompactWithIcon: Story = {
  args: { size: "compact", icon: <SearchX />, title: "No people match your filters", description: "Try a shorter query." },
};

function Gallery() {
  return (
    <div className="flex flex-col gap-6">
      <EmptyState
        icon={<ListX />}
        title="No runs match these filters"
        description="Try widening the date range, or clear the filters to see every run."
        actions={
          <Button variant="outline" size="sm">
            Clear filters
          </Button>
        }
      />
      <EmptyState
        surface="card"
        icon={<ScrollText />}
        title="No activity to audit yet"
        description="Runs and chats appear here as soon as a workflow or an agent has run."
      />
      <EmptyState size="compact" surface="dashed" title="No workflow ran in this window." />
      <EmptyState size="compact" icon={<SearchX />} title="No people match your filters" description="Try a shorter query." />
    </div>
  );
}

export const AllVariants: Story = { render: () => <Gallery /> };

export const AllVariantsDark: Story = { render: () => <Gallery />, globals: { theme: "dark" } };
