import type { Meta, StoryObj } from "@storybook/react-vite";

import { seriesColumns } from "~/utils/audit-logs-overview";
import { ActivityChart } from "./activity-chart";
import { RUN_SERIES } from "./overview-story-fixtures";

const meta = {
  title: "Features/Logs/Overview/ActivityChart",
  component: ActivityChart,
  args: { columns: seriesColumns(RUN_SERIES, "UTC"), ariaLabel: "Runs per day, last 7 days" },
  decorators: [
    (Story) => (
      <div className="w-[560px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ActivityChart>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Runs per day for a week, stacked by status; hover a column for its counts. */
export const Default: Story = {};
