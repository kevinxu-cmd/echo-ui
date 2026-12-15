import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunStatusLegend } from "./run-status-legend";

const meta = {
  title: "Features/Logs/RunStatusLegend",
  component: RunStatusLegend,
} satisfies Meta<typeof RunStatusLegend>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A swatch for each run status, as it sits under a run timeline. */
export const Default: Story = {};

/** With the mark for a recorded event. */
export const WithMarks: Story = { args: { marks: true } };
