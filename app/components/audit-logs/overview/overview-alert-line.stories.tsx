import type { Meta, StoryObj } from "@storybook/react-vite";

import type { AttentionRow } from "~/utils/audit-logs-overview";
import { OverviewAlertLine } from "./overview-alert-line";

function rows(n: number): AttentionRow[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `r${i}`,
    title: `Row ${i + 1}`,
    secondary: null,
    ageLabel: null,
    ageMs: null,
    trailing: null,
    segments: [],
    hot: false,
    drill: "#",
  }));
}

const meta = {
  title: "Features/Logs/Overview/OverviewAlertLine",
  component: OverviewAlertLine,
  args: {
    sections: [
      { kind: "waiting", rows: rows(2), viewAllHref: "#waiting" },
      { kind: "failing", rows: rows(1), viewAllHref: "#failing" },
      { kind: "flagged", rows: rows(3), viewAllHref: "#flagged" },
    ],
  },
} satisfies Meta<typeof OverviewAlertLine>;
export default meta;

type Story = StoryObj<typeof meta>;

/** One pill per signal that needs a person, each linking to its list. */
export const Default: Story = {};

/** Only runs waiting. */
export const Waiting: Story = { args: { sections: [{ kind: "waiting", rows: rows(1), viewAllHref: "#waiting" }] } };
