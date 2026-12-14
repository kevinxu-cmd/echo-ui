import type { Meta, StoryObj } from "@storybook/react-vite";

import { Avatar } from "~/components/ui/atoms/avatar";
import { Button } from "~/components/ui/atoms/button";
import { HoverCard } from "~/components/ui/molecules/hover-card";

const meta = {
  title: "Molecules/HoverCard",
  component: HoverCard,
  parameters: { layout: "centered" },
} satisfies Meta<typeof HoverCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A person preview: hover the name to see who they are without leaving the page. */
export const Default: Story = {
  parameters: { docs: { story: { height: 104 } } },
  args: {
    openDelay: 0,
    content: (
      <div className="flex items-center gap-2">
        <Avatar name="Sam Okafor" size="sm" />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">Sam Okafor</span>
          <span className="truncate text-[var(--text-secondary)]">Workspace admin</span>
        </div>
      </div>
    ),
    children: <Button variant="link">Sam Okafor</Button>,
  },
};

/** The shape rows in the Priority panel use: the title with its age, then the state. */
export const PriorityRow: Story = {
  parameters: { docs: { story: { height: 104 } } },
  args: {
    openDelay: 0,
    side: "right",
    align: "start",
    content: (
      <div className="flex flex-col gap-[4px]">
        <div className="flex items-start justify-between gap-[8px]">
          <span className="text-small text-[var(--text-primary)]">Support Escalation</span>
          <span className="shrink-0 text-small text-[var(--text-muted)]">4m</span>
        </div>
        <div className="flex items-center gap-[6px]">
          <span
            className="size-[6px] shrink-0 rounded-full"
            style={{ background: "var(--accent-dark-yellow)" }}
            aria-hidden
          />
          <span className="text-small text-[var(--text-secondary)]">Waiting on approval</span>
        </div>
      </div>
    ),
    children: (
      <Button variant="outline" size="sm">
        Support Escalation
      </Button>
    ),
  },
};
