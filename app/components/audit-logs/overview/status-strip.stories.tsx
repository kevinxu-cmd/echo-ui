import type { Meta, StoryObj } from "@storybook/react-vite";

import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { StatusStrip } from "./status-strip";

const meta = {
  title: "Features/Logs/StatusStrip",
  component: StatusStrip,
  argTypes: { statuses: { control: false } },
} satisfies Meta<typeof StatusStrip>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Healthy: Story = {
  args: {
    statuses: Array.from<unknown, WorkflowRunStatus>({ length: 20 }, (_, index) =>
      index === 7 ? "failed" : "succeeded",
    ),
  },
};

export const Troubled: Story = {
  args: {
    statuses: [
      "succeeded",
      "failed",
      "failed",
      "waiting",
      "failed",
      "cancelled",
      "rejected",
      "running",
      "pending",
      "succeeded",
    ],
  },
};

export const ShortHistory: Story = {
  args: { statuses: ["succeeded", "waiting", "failed"] },
};

export const NoRuns: Story = {
  args: { statuses: [] },
};

export const TenWide: Story = {
  args: { statuses: ["succeeded", "succeeded", "failed", "waiting"], max: 10 },
};
