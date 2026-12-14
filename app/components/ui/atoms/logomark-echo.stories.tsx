import type { Meta, StoryObj } from "@storybook/react-vite";
import LogomarkEcho, { LogomarkEchoStatic } from "./logomark-echo";

const meta = {
  title: "Atoms/LogomarkEcho",
  component: LogomarkEcho,
  argTypes: {
    height: { control: "number" },
    waveCount: { control: { type: "range", min: 1, max: 6, step: 1 } },
    duration: { control: "number" },
    maxScale: { control: "number" },
    waveOpacity: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
    pulse: { control: "boolean" },
    paused: { control: "boolean" },
  },
} satisfies Meta<typeof LogomarkEcho>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * The animated mark at 120px. The mark defaults to white, so the examples give
 * it the theme's text color to read in both themes.
 */
export const Playground: Story = {
  name: "Animated",
  args: { height: 120, markColor: "var(--text-primary)", arcColor: "var(--accent-orange)" },
  // The waves spread past the mark's box, up and to the right, by maxScale - 1
  // of its size: about 37px here. The frame needs that room to show them whole.
  decorators: [
    (Story) => (
      <div className="pt-4 pr-4">
        <Story />
      </div>
    ),
  ],
};

/** `waveCount`, `duration`, and `maxScale` tune the ripple: five waves, a three-second cycle, and a wider spread. */
export const BiggerSlowerSonar: Story = {
  name: "Custom waves",
  // A 1.8 spread reaches about 54px past the mark's box.
  decorators: [
    (Story) => (
      <div className="pt-8 pr-8">
        <Story />
      </div>
    ),
  ],
  args: {
    height: 120,
    markColor: "var(--text-primary)",
    arcColor: "var(--accent-orange)",
    waveCount: 5,
    duration: 3,
    maxScale: 1.8,
  },
};

/** `paused` freezes the animation where it is, without unmounting the mark. */
export const Paused: Story = {
  args: { height: 120, markColor: "var(--text-primary)", arcColor: "var(--accent-orange)", paused: true },
};

/** At 20px, the size `ThinkingIndicator` uses. */
export const ThinkingSize: Story = {
  name: "Thinking size (20px)",
  args: { height: 20, markColor: "var(--text-primary)", arcColor: "var(--accent-orange)" },
};

/**
 * `LogomarkEchoStatic`, the still mark for app chrome and empty states. Both
 * fills default to theme colors, so it follows dark mode on its own.
 */
export const Static: Story = {
  name: "Static (chrome and empty states)",
  render: () => <LogomarkEchoStatic height={120} />,
};
