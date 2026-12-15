import type { Meta, StoryObj } from "@storybook/react-vite";

import { RUN_STATUS_NAMES } from "~/lib/workflows.mappers";
import { RunStatusPill } from "./run-status-pill";

const meta = {
  title: "Features/Runs/RunStatusPill",
  component: RunStatusPill,
  args: { status: "succeeded" },
  argTypes: { status: { control: "select", options: RUN_STATUS_NAMES } },
} satisfies Meta<typeof RunStatusPill>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Every status a run can be in, each in its own color. */
export const AllStatuses: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      {RUN_STATUS_NAMES.map((status) => (
        <RunStatusPill key={status} status={status} />
      ))}
    </div>
  ),
};

/** One pill; pick the status from the controls. */
export const Single: Story = {};
