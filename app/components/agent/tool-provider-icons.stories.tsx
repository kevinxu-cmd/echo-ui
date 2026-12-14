import type { Meta, StoryObj } from "@storybook/react-vite";

import { BraveSearchIcon, ToolProviderIcon } from "./tool-provider-icons";

const meta = {
  title: "Features/Agent/ToolProviderIcon",
  component: ToolProviderIcon,
  args: { provider: "slack", size: 20 },
  argTypes: {
    size: { control: { type: "range", min: 12, max: 64, step: 2 } },
  },
} satisfies Meta<typeof ToolProviderIcon>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Logos for a few providers, each labeled with the slug that draws it. A
 * generic tool, such as web search, draws a matching icon instead of a brand,
 * and a slug it does not know draws a plug.
 */
export const ProviderSlugs: Story = {
  name: "Provider logos",
  render: () => (
    <div className="grid grid-cols-4 gap-x-6 gap-y-4">
      {["slack", "notion", "jira", "github", "google_gmail", "brave_search", "web_search", "acme_crm"].map(
        (slug) => (
          <div key={slug} className="flex items-center gap-2">
            <ToolProviderIcon provider={slug} size={20} />
            <code className="font-mono text-caption text-[var(--text-secondary)]">{slug}</code>
          </div>
        ),
      )}
    </div>
  ),
};

// One logo with Storybook controls. The docs show several in ProviderSlugs.
export const Playground: Story = {
  tags: ["!docs"],
};

// BraveSearchIcon is not used in the app: ToolProviderIcon draws the Brave
// logo for `brave_search` through the shared registry (see ProviderSlugs). Kept
// here for the Storybook canvas only.
export const BraveMark: Story = {
  tags: ["!docs"],
  render: () => (
    <div className="flex items-end gap-4">
      <BraveSearchIcon size={16} />
      <BraveSearchIcon size={24} />
      <BraveSearchIcon size={40} />
    </div>
  ),
};
