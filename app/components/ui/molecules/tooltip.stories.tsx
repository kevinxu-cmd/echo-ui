import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bold, Bot, ChartArea, Code, FolderOpen, Italic, Link, MessagesSquare, Underline, Workflow } from "lucide-react";

import { Button } from "../atoms/button";
import { Checkbox } from "../atoms/checkbox";
import { Switch } from "../atoms/switch";
import { Tooltip } from "./tooltip";

const meta = {
  title: "Molecules/Tooltip",
  component: Tooltip,
  parameters: { layout: "centered" },
  args: {
    label: "Chats",
    children: (
      <Button variant="secondary" size="icon" aria-label="Chats">
        <MessagesSquare aria-hidden className="size-5" />
      </Button>
    ),
  },
} satisfies Meta<typeof Tooltip>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {
  args: { side: "right" },
};

// The collapsed app-sidebar rail: icon-only items on a secondary surface, each
// with an immediate tooltip to the right.
export const CollapsedRail: Story = {
  render: () => (
    <div className="flex w-[48px] flex-col items-center gap-[2px] rounded-lg bg-[var(--bg-secondary)] p-1">
      {[
        { label: "Chats", icon: MessagesSquare },
        { label: "Dataroom", icon: FolderOpen },
        { label: "Agent Library", icon: Bot },
        { label: "Workflow", icon: Workflow },
        { label: "Audit Logs", icon: ChartArea },
      ].map(({ label, icon: Icon }) => (
        <Tooltip key={label} label={label} side="right" delayDuration={0}>
          <Button variant="secondary" size="icon" aria-label={label}>
            <Icon aria-hidden className="size-5" />
          </Button>
        </Tooltip>
      ))}
    </div>
  ),
};

// Hover one button and wait for its bubble, then slide along the row: every
// neighbour opens at once, because the skip-delay window lives on the shared
// provider rather than on each tooltip.
export const ToolbarSkipDelay: Story = {
  render: () => (
    <div role="toolbar" aria-label="Formatting" className="flex items-center gap-[2px] rounded-lg border border-solid border-border-subtle p-1">
      {[
        { label: "Bold", icon: Bold },
        { label: "Italic", icon: Italic },
        { label: "Underline", icon: Underline },
        { label: "Code", icon: Code },
        { label: "Link", icon: Link },
      ].map(({ label, icon: Icon }) => (
        <Tooltip key={label} label={label}>
          <Button variant="secondary" size="icon" aria-label={label}>
            <Icon aria-hidden className="size-[18px]" />
          </Button>
        </Tooltip>
      ))}
    </div>
  ),
};

// A disabled control can neither take focus nor report hover, so Tooltip wraps
// it in a focusable span: the reason stays one hover or one Tab away.
export const DisabledTrigger: Story = {
  args: {
    label: "Finish the requirements above to publish",
    children: <Button disabled>Publish</Button>,
  },
};

// Checkbox and Switch forward their ref, so each is a trigger with no wrapper;
// a disabled one gets the same focusable span as a disabled Button.
export const CheckboxAndSwitch: Story = {
  render: () => (
    <div className="flex items-center gap-6">
      <Tooltip label="Selects every row on this page">
        <Checkbox checked onChange={() => {}} ariaLabel="Select all" />
      </Tooltip>
      <Tooltip label="Only admins can change this">
        <Checkbox checked={false} onChange={() => {}} ariaLabel="Select Ada" disabled />
      </Tooltip>
      <Tooltip label="Pauses alerts until Monday">
        <Switch on onChange={() => {}} ariaLabel="Mute" />
      </Tooltip>
      <Tooltip label="Only admins can change this">
        <Switch on={false} onChange={() => {}} ariaLabel="Mute the digest" disabled />
      </Tooltip>
    </div>
  ),
};

// Non-focusable text works too: the usual home for a truncated name.
export const TruncatedText: Story = {
  args: {
    label: "Quarterly revenue reconciliation - final draft v3.pdf",
    children: (
      <span className="block w-[180px] truncate text-body text-[var(--text-primary)]">
        Quarterly revenue reconciliation - final draft v3.pdf
      </span>
    ),
  },
};

export const Sides: Story = {
  render: () => (
    <div className="flex items-center gap-6 p-10">
      {(["top", "right", "bottom", "left"] as const).map((side) => (
        <Tooltip key={side} label={side} side={side} delayDuration={0}>
          <Button variant="secondary" size="sm">
            {side}
          </Button>
        </Tooltip>
      ))}
    </div>
  ),
};
