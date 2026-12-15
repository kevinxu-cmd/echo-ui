import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bot, MessageSquare, UserCheck, Wrench } from "lucide-react";

import { runStatusChip } from "~/lib/workflow-view";
import { TimelineLane } from "./timeline-lane";
import { barOf } from "./timeline-story-fixtures";

const meta = {
  title: "Features/Logs/Timeline/TimelineLane",
  component: TimelineLane,
  args: {
    bar: barOf("classify"),
    chip: runStatusChip("succeeded"),
    icon: Bot,
    name: "Classify ticket",
    trailing: "3.2s",
    trackPx: 720,
    ariaLabel: "Classify ticket, succeeded, 3.2s",
    onClick: () => {},
  },
  decorators: [
    (Story) => (
      <div className="w-[720px] px-2">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TimelineLane>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * A run's lanes. Each label sits inside its bar when it fits and beside it
 * when it does not; tool calls and messages show as counts.
 */
export const Lanes: Story = {
  render: (args) => (
    <div className="flex flex-col">
      <TimelineLane
        {...args}
        counts={[{ key: "tools", icon: Wrench, value: 2, title: "2 tool calls" }]}
      />
      <TimelineLane {...args} bar={barOf("policy")} name="Check refund policy" ariaLabel="Check refund policy" />
      <TimelineLane
        {...args}
        bar={barOf("gate")}
        chip={runStatusChip("waiting")}
        hatched
        icon={UserCheck}
        name="Manager approval"
        trailing="4m 12s"
        ariaLabel="Manager approval, waited 4m 12s"
        marks={[{ id: "ok", pct: 90, tone: "neutral", title: "Approved by Dana Whitfield" }]}
      />
      <TimelineLane
        {...args}
        bar={barOf("draft")}
        chip={runStatusChip("failed")}
        name="Draft reply"
        trailing="2.8s"
        counts={[{ key: "messages", icon: MessageSquare, value: 4, title: "4 messages" }]}
        ariaLabel="Draft reply, failed"
      />
      <TimelineLane
        {...args}
        bar={null}
        chip={runStatusChip("pending")}
        name="Notify owner"
        trailing="Not started"
        ariaLabel="Notify owner, not started"
      />
    </div>
  ),
};
