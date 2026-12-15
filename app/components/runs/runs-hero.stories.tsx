import type { Meta, StoryObj } from "@storybook/react-vite";

import { RunsHero } from "./runs-hero";

const meta = {
  title: "Features/Runs/RunsHero",
  component: RunsHero,
} satisfies Meta<typeof RunsHero>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The faded mark and title that head the Runs launcher. */
export const Default: Story = {};
