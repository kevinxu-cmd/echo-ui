import type { Meta, StoryObj } from "@storybook/react-vite";

import { GOOGLE_SERVICE_LOGOS, GoogleServiceIcon } from "./google-service-icons";

const meta = {
  title: "Features/Agent/GoogleServiceIcon",
  component: GoogleServiceIcon,
  args: { provider: "google_gmail", size: 20 },
  argTypes: {
    provider: { control: "select", options: Object.keys(GOOGLE_SERVICE_LOGOS) },
    size: { control: { type: "range", min: 12, max: 64, step: 2 } },
  },
} satisfies Meta<typeof GoogleServiceIcon>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Every Google product with a logo, each labeled with the provider id that draws it. */
export const All: Story = {
  name: "All Google products",
  render: () => (
    <div className="grid grid-cols-4 gap-x-6 gap-y-5">
      {Object.keys(GOOGLE_SERVICE_LOGOS).map((provider) => (
        <div key={provider} className="flex flex-col items-center gap-2">
          <GoogleServiceIcon provider={provider} size={32} />
          <span className="font-mono text-caption text-[var(--text-secondary)]">{provider}</span>
        </div>
      ))}
    </div>
  ),
};

/** `size` sets the width and height in pixels. It is 20 unless you set it. */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-end gap-4">
      <GoogleServiceIcon provider="google_calendar" size={16} />
      <GoogleServiceIcon provider="google_calendar" />
      <GoogleServiceIcon provider="google_calendar" size={28} />
      <GoogleServiceIcon provider="google_calendar" size={40} />
    </div>
  ),
};

// One logo with Storybook controls. The docs show every logo in All instead.
export const Playground: Story = {
  tags: ["!docs"],
};

// A provider with no logo renders nothing at all, which would be an empty
// preview in the docs; the component's summary says so instead.
export const UnknownRendersNothing: Story = {
  tags: ["!docs"],
  args: { provider: "google_keep" },
};
