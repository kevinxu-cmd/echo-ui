import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { MoreHorizontal } from "lucide-react";
import { cardArt } from "~/utils/card-art";

import { LibraryCard } from "./library-card";
import { UseInButton } from "./use-in-button";

/**
 * The reveal is hover-gated on `group/card`, so the stories force the button
 * visible and supply the group the real card provides.
 */
const withCardGroup: Decorator = (Story) => (
  <div className="group/card w-[320px] max-w-full rounded-lg bg-[var(--bg-primary)] p-3 [&_button]:opacity-100">
    <Story />
  </div>
);

const meta = {
  title: "Molecules/UseInButton",
  component: UseInButton,
  decorators: [withCardGroup],
  args: { kind: "agent", id: "a1", name: "Support Triage" },
} satisfies Meta<typeof UseInButton>;
export default meta;

type Story = StoryObj<typeof meta>;

/** On an agent card: opens a new chat with that agent selected. */
export const Agent: Story = {};

/** On a workflow card: opens Runs filtered to that workflow. */
export const Workflow: Story = {
  args: { kind: "workflow", id: "w1", name: "Renewal risk sweep" },
};

/** Not ready: the control stays in place at half opacity, and its tooltip says why. */
export const Disabled: Story = {
  args: { kind: "agent", id: "a1", name: "Support Triage", disabled: true },
};

/** In place on a `LibraryCard`, beside the actions menu, with a name long enough to truncate. */
export const InsideCard: Story = {
  render: (args) => (
    <LibraryCard
      art={cardArt("Enterprise support triage agent with a very long name", "agent-chat", "banner")}
      name="Enterprise support triage agent with a very long name"
      blurb="Reads every inbound ticket, tags it, and routes the urgent ones to a person."
      headerTrailing={
        <span className="pointer-events-auto -my-1 -mr-1.5 flex shrink-0 items-center gap-1">
          <UseInButton {...args} />
          <button
            type="button"
            aria-label="Actions"
            className="flex size-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </button>
        </span>
      }
    />
  ),
};
