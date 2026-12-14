import type { Meta, StoryObj } from "@storybook/react-vite";
import { Building2, Globe, Plug, User, Users } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";

import { SectionHeader } from "./section-header";

const VIEW_ALL = (
  <button
    type="button"
    className="shrink-0 cursor-pointer rounded-[8px] px-1.5 py-0.5 text-small font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)]"
  >
    View all
  </button>
);

const meta = {
  title: "Molecules/SectionHeader",
  component: SectionHeader,
  argTypes: {
    icon: { control: false },
    trailing: { control: false },
  },
  args: { title: "Dashboard" },
  decorators: [
    (Story) => (
      <div className="w-[640px] max-w-full rounded-lg bg-[var(--bg-primary)] p-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SectionHeader>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A plain heading. */
export const TitleOnly: Story = {};

/** `trailing` puts controls at the end of the row, such as a period picker. */
export const WithPeriodButton: Story = {
  args: {
    trailing: (
      <Button variant="secondary" size="sm">
        Last 7 days
      </Button>
    ),
  },
};

/** `caption` adds muted text after the title. */
export const WithCaption: Story = {
  args: {
    title: "Trending",
    caption: "What changed vs the previous 7 days",
    trailing: (
      <Button variant="secondary" size="sm">
        Biggest change
      </Button>
    ),
  },
};

/** With an `icon`, the header becomes a shelf heading, with the count in a pill and a rule to the end of the row. */
export const WithIconAndCount: Story = {
  args: { id: "section", icon: Building2, title: "Organization", count: 12 },
};

/** A shelf heading with a View all button at the end of its rule. */
export const WithIconAndViewAll: Story = {
  args: { id: "section", icon: Building2, title: "Organization", count: 12, trailing: VIEW_ALL },
};

/** A count such as "24+", for a shelf that holds more than it has loaded. */
export const OpenEndedCount: Story = {
  args: { id: "section", icon: Globe, title: "Community", count: "24+", trailing: VIEW_ALL },
};

/** A stack of shelf headings, as the Dataroom shows them. */
export const DataroomShelves: Story = {
  render: () => (
    <div className="flex flex-col gap-6">
      <SectionHeader id="connectors" icon={Plug} title="Connectors" count={2} trailing={VIEW_ALL} />
      <SectionHeader id="org" icon={Building2} title="Organization" count={1} />
      <SectionHeader id="teams" icon={Users} title="Teams" count={3} />
      <SectionHeader id="personal" icon={User} title="Personal" count={1} />
    </div>
  ),
};
