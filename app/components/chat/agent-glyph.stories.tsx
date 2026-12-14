import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentGlyph } from "./agent-glyph";

const meta = {
  title: "Features/Chat/AgentGlyph",
  component: AgentGlyph,
  args: {
    iconName: "Scale",
    color: "#0d9488",
    size: "md",
  },
  argTypes: {
    size: { control: "inline-radio", options: ["md", "sm"] },
  },
} satisfies Meta<typeof AgentGlyph>;
export default meta;

type Story = StoryObj<typeof meta>;

// The workbench's controls story; Sizes shows the same glyph in the docs.
export const Playground: Story = { tags: ["!docs"] };

/** The two sizes: `md` (40px) for the agent picker's rows, and `sm` (24px) for compact rows such as the rerun menu. */
export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-center gap-3">
      <AgentGlyph {...args} size="md" />
      <AgentGlyph {...args} size="sm" />
    </div>
  ),
};

/** An agent with no icon configured gets a document icon in the muted, disabled color, whatever its color. */
export const Fallback: Story = {
  args: { iconName: null, color: null },
  // `color` is a real, meaningful null here (the iconless fallback never
  // shows a color), but the shared preview's color-control matcher infers a
  // control from any arg named "color" and warns when the value isn't a
  // string. Excluding it from this story's controls (rather than the value)
  // keeps the prop genuinely null.
  parameters: { controls: { exclude: ["color"] } },
  render: (args) => (
    <div className="flex items-center gap-3">
      <AgentGlyph {...args} size="md" />
      <AgentGlyph {...args} size="sm" />
    </div>
  ),
};

/** Agents in different colors, with the iconless fallback at the end. */
export const Palette: Story = {
  render: () => (
    <div className="flex items-center gap-3">
      <AgentGlyph iconName="Scale" color="#0d9488" />
      <AgentGlyph iconName="Megaphone" color="#db2777" />
      <AgentGlyph iconName="TrendingUp" color="#2563eb" />
      <AgentGlyph iconName="Landmark" color="#d97706" />
      <AgentGlyph iconName="Stethoscope" color="#16a34a" />
      <AgentGlyph />
    </div>
  ),
};
