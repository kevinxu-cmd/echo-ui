import type { Meta, StoryObj } from "@storybook/react-vite";

import { resolveOverviewWindow } from "~/utils/audit-logs-overview";
import { PeriodControl } from "./period-control";

const NOW = new Date(2026, 7, 31, 12, 0, 0).getTime();

function at(search: string) {
  const params = new URLSearchParams(search);
  return { search: params, window: resolveOverviewWindow(params, NOW), now: NOW };
}

const meta = {
  title: "Features/Logs/Overview/PeriodControl",
  component: PeriodControl,
  args: at(""),
  parameters: { docs: { story: { height: 360 } } },
} satisfies Meta<typeof PeriodControl>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The Dashboard's period picker on its default period; click it for presets and a custom range. */
export const Default: Story = {};

/** A custom range. */
export const CustomRange: Story = { args: at("date_from=2026-08-01&date_to=2026-08-15") };
