import type { Meta, StoryObj } from "@storybook/react-vite";

import { resolveOverviewWindow } from "~/utils/audit-logs-overview";
import { OverviewEmptyEver, OverviewEmptyPeriod } from "./overview-empty";

const NOW = new Date(2026, 7, 31, 12, 0, 0).getTime();
const SEARCH = new URLSearchParams();

const meta = {
  title: "Features/Logs/Overview/OverviewEmpty",
  component: OverviewEmptyEver,
  decorators: [
    (Story) => (
      <div className="w-[880px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof OverviewEmptyEver>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Nothing has run yet: what the Dashboard will show, and where to start. */
export const NothingEver: Story = {};

/** Activity exists, but none in the chosen period. */
export const NothingInPeriod: Story = {
  render: () => <OverviewEmptyPeriod window={resolveOverviewWindow(SEARCH, NOW)} search={SEARCH} />,
};
