import type { Meta, StoryObj } from "@storybook/react-vite";

import { Heading, Text } from "./text";

const SIZES = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "h7",
  "paragraph",
  "body",
  "small",
  "caption",
] as const;
const WEIGHTS = ["regular", "mid-regular", "medium", "semibold", "bold"] as const;
const COLORS = ["primary", "secondary", "muted", "disabled", "inverse"] as const;
const LEVELS = [1, 2, 3, 4, 5, 6] as const;

const meta = {
  title: "Atoms/Text",
  component: Text,
  args: { children: "The quick brown fox jumps over the lazy dog", size: "body" },
  argTypes: {
    size: { control: "select", options: SIZES },
    weight: { control: "select", options: WEIGHTS },
    color: { control: "select", options: COLORS },
    align: { control: "inline-radio", options: ["left", "center", "right"] },
    truncate: { control: "boolean" },
  },
} satisfies Meta<typeof Text>;
export default meta;

type Story = StoryObj<typeof meta>;

// The docs have no controls panel, and Sizes already shows the default.
export const Playground: Story = { tags: ["!docs"] };

/** Every step of the type scale, from `h1` to `caption`. */
export const Sizes: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      {SIZES.map((size) => (
        <Text key={size} size={size}>
          {size} - The quick brown fox
        </Text>
      ))}
    </div>
  ),
};

/** The five weights, at the `paragraph` size. */
export const Weights: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      {WEIGHTS.map((weight) => (
        <Text key={weight} size="paragraph" weight={weight}>
          {weight} - The quick brown fox
        </Text>
      ))}
    </div>
  ),
};

/** The five text colors. `inverse` is for text on an inverse surface. */
export const Colors: Story = {
  render: () => (
    <div className="flex flex-col items-start gap-2">
      {COLORS.filter((c) => c !== "inverse").map((color) => (
        <Text key={color} size="paragraph" color={color}>
          {color}
        </Text>
      ))}
      <div className="mt-1 rounded-md bg-[var(--bg-inverse)] px-3 py-1">
        <Text size="paragraph" color="inverse">
          inverse
        </Text>
      </div>
    </div>
  ),
};

/** `align` sets left, center, or right alignment. */
export const Alignment: Story = {
  render: () => (
    <div className="flex w-[320px] max-w-full flex-col gap-2 rounded-md border border-border-default p-3">
      <Text align="left">Left aligned</Text>
      <Text align="center">Center aligned</Text>
      <Text align="right">Right aligned</Text>
    </div>
  ),
};

/**
 * `truncate` keeps the text to one line and ends it with an ellipsis. The
 * parent needs a width for the text to truncate against.
 */
export const Truncated: Story = {
  render: () => (
    <div className="w-[220px] rounded-md border border-border-default p-2">
      <Text truncate>
        This is a very long single line of text that should be truncated with an ellipsis.
      </Text>
    </div>
  ),
};

/** `Heading` at each level, with the size that level implies. */
export const Headings: Story = {
  render: () => (
    <div className="flex flex-col gap-2">
      {LEVELS.map((level) => (
        <Heading key={level} level={level}>
          Heading level {level}
        </Heading>
      ))}
    </div>
  ),
};
