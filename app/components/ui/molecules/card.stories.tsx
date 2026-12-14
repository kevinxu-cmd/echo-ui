import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "../atoms/button";
import { Heading, Text } from "../atoms/text";
import { Card, CardRow } from "./card";

const PADDINGS = ["none", "sm", "md"] as const;
const ELEVATIONS = [0, 1, 2] as const;

const meta = {
  title: "Molecules/Card",
  component: Card,
  argTypes: {
    padding: { control: "inline-radio", options: PADDINGS },
    elevation: { control: "inline-radio", options: ELEVATIONS },
  },
  decorators: [
    (Story) => (
      <div className="w-[360px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Card>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A card with the default padding, holding a title and a line of text. */
export const Playground: Story = {
  name: "Default",
  args: {
    children: (
      <>
        <Heading level={3} size="h7">
          Card title
        </Heading>
        <Text color="secondary" className="mt-1">
          Cards are the base surface for grouped content.
        </Text>
      </>
    ),
  },
};

/** `none`, `sm` (12px), and `md` (16px, the default). */
export const Padding: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      {PADDINGS.map((padding) => (
        <Card key={padding} padding={padding}>
          <Text>padding: {padding}</Text>
        </Card>
      ))}
    </div>
  ),
};

/** Elevations `0`, `1`, and `2`: at rest, raised, and floating. */
export const Elevation: Story = {
  render: () => (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3">
      {ELEVATIONS.map((elevation) => (
        <Card key={elevation} elevation={elevation}>
          <Text>elevation {elevation}</Text>
        </Card>
      ))}
    </div>
  ),
};

/** `CardRow` divides a card with no padding into rows, each with its label and value at the two ends. */
export const WithRows: Story = {
  render: () => (
    <Card padding="none">
      <CardRow>
        <Text weight="medium">Workspace</Text>
        <Text color="secondary">Echo</Text>
      </CardRow>
      <CardRow>
        <Text weight="medium">Plan</Text>
        <Text color="secondary">Pro</Text>
      </CardRow>
      <CardRow>
        <Text weight="medium">Seats</Text>
        <Button variant="outline" size="sm">
          Manage
        </Button>
      </CardRow>
    </Card>
  ),
};
