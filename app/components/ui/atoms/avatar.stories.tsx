import type { Meta, StoryObj } from "@storybook/react-vite";

import { Avatar } from "./avatar";

// Inline SVG (base64) so the image variants render deterministically offline -
// no network fetch, so build-storybook and the docs snapshot are stable.
const IMG =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI5NiIgaGVpZ2h0PSI5NiI+PHJlY3Qgd2lkdGg9Ijk2IiBoZWlnaHQ9Ijk2IiBmaWxsPSIjM2I3NmY2Ii8+PGNpcmNsZSBjeD0iNDgiIGN5PSIzOCIgcj0iMTciIGZpbGw9IiNmZmZmZmYiLz48cmVjdCB4PSIyMCIgeT0iNjAiIHdpZHRoPSI1NiIgaGVpZ2h0PSIzNCIgcng9IjE3IiBmaWxsPSIjZmZmZmZmIi8+PC9zdmc+";

const meta = {
  title: "Atoms/Avatar",
  component: Avatar,
  args: { name: "Jordan Reyes" },
  argTypes: { size: { control: "inline-radio", options: ["sm", "md", "lg"] } },
} satisfies Meta<typeof Avatar>;
export default meta;

type Story = StoryObj<typeof meta>;

// The docs have no controls panel, and Initials already shows the default.
export const Playground: Story = { tags: ["!docs"] };

/** With no image, the avatar shows the first letter of each of the first two words of `name`. */
export const Initials: Story = { args: { name: "Jordan Reyes" } };

/** With `src`, the image fills the circle and `name` becomes its alt text. */
export const WithImage: Story = { args: { name: "Echo Assistant", src: IMG } };

/** `initials` replaces the derived pair, for a name whose initials are not its first letters. */
export const CustomInitials: Story = { args: { name: "Echo Assistant", initials: "AI" } };

/** `sm` (24px), `md` (32px, the default), and `lg` (40px), with initials and with an image. */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-center gap-6">
      <div className="flex items-center gap-3">
        <Avatar name="Jordan Reyes" size="sm" />
        <Avatar name="Jordan Reyes" size="md" />
        <Avatar name="Jordan Reyes" size="lg" />
      </div>
      <div className="flex items-center gap-3">
        <Avatar name="Echo Assistant" size="sm" src={IMG} />
        <Avatar name="Echo Assistant" size="md" src={IMG} />
        <Avatar name="Echo Assistant" size="lg" src={IMG} />
      </div>
    </div>
  ),
};
