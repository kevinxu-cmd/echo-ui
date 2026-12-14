import type { Meta, StoryObj } from "@storybook/react-vite";
import { Bold, Italic, Underline } from "lucide-react";

import { Button } from "../atoms/button";
import { ButtonGroup } from "./button-group";

const meta = {
  title: "Molecules/ButtonGroup",
  component: ButtonGroup,
  argTypes: { attached: { control: "boolean" } },
} satisfies Meta<typeof ButtonGroup>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Outline buttons joined into one control. */
export const Attached: Story = {
  render: () => (
    <ButtonGroup aria-label="Range">
      <Button variant="outline">Day</Button>
      <Button variant="outline">Week</Button>
      <Button variant="outline">Month</Button>
    </ButtonGroup>
  ),
};

/** `attached={false}` spaces the buttons 8px apart, for actions that sit together without forming one control. */
export const Spaced: Story = {
  render: () => (
    <ButtonGroup attached={false}>
      <Button variant="secondary">Cancel</Button>
      <Button>Save</Button>
    </ButtonGroup>
  ),
};

/** Icon buttons joined into a toolbar. Each needs an `aria-label`, since it has no text. */
export const IconToolbar: Story = {
  render: () => (
    <ButtonGroup aria-label="Formatting">
      <Button variant="outline" size="icon" aria-label="Bold">
        <Bold aria-hidden className="size-4" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Italic">
        <Italic aria-hidden className="size-4" />
      </Button>
      <Button variant="outline" size="icon" aria-label="Underline">
        <Underline aria-hidden className="size-4" />
      </Button>
    </ButtonGroup>
  ),
};
