import type { Meta, StoryObj } from "@storybook/react-vite";

import { CellRain } from "./cell-rain";

const meta = {
  title: "Features/Auth/CellRain",
  component: CellRain,
} satisfies Meta<typeof CellRain>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The sign-in page's panel: cells fall and gather into the mark. It holds still under reduced motion. */
export const Default: Story = {
  render: () => <CellRain className="h-[480px] w-[420px] overflow-hidden rounded-[16px]" />,
};
