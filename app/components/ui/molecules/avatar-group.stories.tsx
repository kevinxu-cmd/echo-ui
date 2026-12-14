import type { Meta, StoryObj } from "@storybook/react-vite";

import { AvatarGroup } from "./avatar-group";

// Inline SVG (base64) so the image avatar renders deterministically offline.
const IMG =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI5NiIgaGVpZ2h0PSI5NiI+PHJlY3Qgd2lkdGg9Ijk2IiBoZWlnaHQ9Ijk2IiBmaWxsPSIjM2I3NmY2Ii8+PGNpcmNsZSBjeD0iNDgiIGN5PSIzOCIgcj0iMTciIGZpbGw9IiNmZmZmZmYiLz48cmVjdCB4PSIyMCIgeT0iNjAiIHdpZHRoPSI1NiIgaGVpZ2h0PSIzNCIgcng9IjE3IiBmaWxsPSIjZmZmZmZmIi8+PC9zdmc+";

const TEAM = [
  { id: "u1", name: "Sam Rivera" },
  { id: "u2", name: "Echo Assistant", src: IMG },
  { id: "u3", name: "Jordan Reyes" },
  { id: "u4", name: "Ada Lovelace" },
  { id: "u5", name: "Grace Hopper" },
  { id: "u6", name: "Alan Turing" },
];

const meta = {
  title: "Molecules/AvatarGroup",
  component: AvatarGroup,
  parameters: { layout: "centered" },
  args: { people: TEAM, max: 4, "aria-label": `${TEAM.length} members` },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md", "lg"] } },
} satisfies Meta<typeof AvatarGroup>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Hover an avatar for the person's name. */
export const Playground: Story = {};

/** Overlapping stacks at each size; past `max` the rest collapse into "+N". */
export const Sizes: Story = {
  render: (args) => (
    <div className="flex flex-col gap-4">
      {(["sm", "md", "lg"] as const).map((size) => (
        <AvatarGroup key={size} {...args} size={size} />
      ))}
    </div>
  ),
};

/** Everyone fits, so there is no "+N" chip. */
export const NoOverflow: Story = {
  args: { people: TEAM.slice(0, 3), "aria-label": "3 members" },
};
