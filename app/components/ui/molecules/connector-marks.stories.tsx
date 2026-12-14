import type { Meta, StoryObj } from "@storybook/react-vite";

import { ConnectorMarks } from "./connector-marks";

const meta = {
  title: "Molecules/ConnectorMarks",
  component: ConnectorMarks,
  args: { providers: ["slack", "jira"] },
} satisfies Meta<typeof ConnectorMarks>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Each provider as its logo. */
export const Default: Story = {};

/** Past three logos, the rest collapse into a count. */
export const Overflow: Story = {
  args: { providers: ["gmail", "google_calendar", "google_drive", "slack", "jira"] },
};

/** `max` sets how many logos show before the count. */
export const CustomLimit: Story = {
  args: { providers: ["slack", "jira", "gmail"], max: 1 },
};

/** An agent that uses only built-in tools shows a wrench. */
export const BuiltInTools: Story = {
  name: "Built-in tools",
  args: { providers: [], showToolMark: true },
};

/** With nothing to show, a muted dash holds the place, as in a table column. */
export const NoProviders: Story = {
  args: { providers: [] },
};
