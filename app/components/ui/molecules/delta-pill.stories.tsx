import type { Meta, StoryObj } from "@storybook/react-vite";

import { DeltaPill } from "./delta-pill";

const meta = {
  title: "Molecules/DeltaPill",
  component: DeltaPill,
  args: {
    label: "+13%",
    direction: "up",
    tone: "good",
    title: "+148 vs the previous 7 days",
    ariaLabel: "up 13 percent",
  },
} satisfies Meta<typeof DeltaPill>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A rise in a figure where more is better, such as runs. */
export const GoodIncrease: Story = {};

/** The same rise is bad news for a figure such as failed runs. */
export const BadIncrease: Story = {
  args: {
    label: "+22%",
    direction: "up",
    tone: "bad",
    title: "+6 vs the previous 7 days",
    ariaLabel: "up 22 percent",
  },
};

/** A fall can be good news too, such as a shorter median duration. */
export const GoodDecrease: Story = {
  args: {
    label: "-18%",
    direction: "down",
    tone: "good",
    title: "-7s vs the previous 7 days",
    ariaLabel: "down 18 percent",
  },
};

/** A change too small to matter reads as flat and neutral. */
export const NoChange: Story = {
  args: {
    label: "0%",
    direction: "flat",
    tone: "neutral",
    title: "+1 vs the previous 7 days",
    ariaLabel: "no change",
  },
};
