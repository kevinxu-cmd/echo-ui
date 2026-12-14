import type { Meta, StoryObj } from "@storybook/react-vite";
import { HelpCircle } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import { VisibilityTierHelpContent } from "./visibility-tier-help";

const meta = {
  title: "Features/Agent/VisibilityTierHelp",
  component: VisibilityTierHelpContent,
} satisfies Meta<typeof VisibilityTierHelpContent>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The help text on its own, in a panel like the one it opens in. */
export const Content: Story = {
  name: "Default",
  render: (args) => (
    <div className="w-[296px] max-w-full rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2.5 text-small leading-[1.45] text-[var(--text-secondary)] shadow-sm">
      <VisibilityTierHelpContent {...args} />
    </div>
  ),
};

/**
 * In an agent's settings, the help button beside Visibility opens the text in
 * a panel. Click the question mark to see it.
 */
export const InHelpPopover: Story = {
  name: "Opened from a help button",
  parameters: { docs: { story: { height: 296 } } },
  render: () => (
    <div className="flex items-center gap-1 text-small font-medium text-[var(--text-secondary)]">
      Visibility
      <Popover>
        <PopoverTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            className="size-5 text-[var(--text-secondary)] hover:bg-transparent hover:text-[var(--text-primary)]"
            aria-label="What do visibility tiers mean?"
          >
            <HelpCircle className="size-3.5" strokeWidth={2} aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Visibility tiers"
          className="w-[296px] p-2.5 text-small font-normal leading-[1.45] text-[var(--text-secondary)]"
        >
          <VisibilityTierHelpContent />
        </PopoverContent>
      </Popover>
    </div>
  ),
};

/** `title` replaces the heading. */
export const CustomTitle: Story = {
  name: "Custom title",
  args: { title: "Who can use this agent?" },
  render: Content.render,
};
