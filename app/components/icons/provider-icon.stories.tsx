import type { Meta, StoryObj } from "@storybook/react-vite";

import { GOOGLE_SERVICE_LOGOS } from "~/components/agent/google-service-icons";
import { BRAND_LOGOS } from "./brand-logo-data";
import { OFFICIAL_LOGO_URL, ProviderIcon, normalizeProviderKey } from "./provider-icon";

const meta = {
  title: "Features/Icons/ProviderIcon",
  component: ProviderIcon,
  args: { slug: "slack", size: 20 },
  argTypes: {
    size: { control: { type: "range", min: 12, max: 64, step: 2 } },
  },
} satisfies Meta<typeof ProviderIcon>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Each logo in a labeled tile, so a catalog story names the slug that draws it. */
function LogoGrid({ slugs }: { slugs: readonly string[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(136px,1fr))] gap-3">
      {slugs.map((slug) => (
        <div
          key={slug}
          className="flex flex-col items-center gap-2 rounded-[10px] border border-solid border-[var(--border-subtle)] p-3"
        >
          <ProviderIcon slug={slug} size={24} />
          <span className="w-full truncate text-center font-mono text-caption text-[var(--text-secondary)]">
            {slug}
          </span>
        </div>
      ))}
    </div>
  );
}

// The workbench's controls story; the docs open on a row of common products.
export const Playground: Story = { tags: ["!docs"] };

/**
 * Pass the slug of a product Echo connects to, and the icon draws that
 * product's own logo. It is 20 pixels square unless you set `size`.
 */
export const Products: Story = {
  name: "Product logos",
  render: () => (
    <div className="flex items-center gap-4">
      <ProviderIcon slug="slack" size={24} />
      <ProviderIcon slug="gmail" size={24} />
      <ProviderIcon slug="google-drive" size={24} />
      <ProviderIcon slug="notion" size={24} />
      <ProviderIcon slug="hubspot" size={24} />
      <ProviderIcon slug="jira" size={24} />
      <ProviderIcon slug="github" size={24} />
      <ProviderIcon slug="dropbox" size={24} />
      <ProviderIcon slug="airtable" size={24} />
    </div>
  ),
};

/**
 * A product's slug can arrive spelled several ways: as a connector tool id,
 * with capitals or hyphens, or as a short alias. Each spelling draws the
 * product's logo; the arrow shows the slug it resolves to.
 */
export const Spellings: Story = {
  name: "Spellings of one product",
  render: () => (
    <div className="flex flex-col gap-2">
      {["slack", "Slack", "slack.send_message", "gmail", "google-drive", "s3"].map((raw) => (
        <div key={raw} className="flex items-center gap-3">
          <ProviderIcon slug={raw} />
          <code className="font-mono text-small text-[var(--text-secondary)]">{raw}</code>
          <span className="text-small text-[var(--text-muted)]">→ {normalizeProviderKey(raw)}</span>
        </div>
      ))}
    </div>
  ),
};

/**
 * Built-in tools that have no brand, such as web search or the calculator,
 * draw a matching icon instead of a logo.
 */
export const GenericTools: Story = {
  render: () => (
    <LogoGrid
      slugs={[
        "web_search",
        "web_research",
        "calculator",
        "code_interpreter",
        "file_reader",
        "mcp_filesystem",
        "http",
        "netsuite",
      ]}
    />
  ),
};

/** A slug the icon does not recognize draws a plug. */
export const UnknownProduct: Story = {
  args: { slug: "acme-crm", size: 24 },
};

/** Every product whose logo ships with the app, labeled with the slug that draws it. */
export const BuiltInLogos: Story = {
  name: "Logos that ship with the app",
  render: () => <LogoGrid slugs={Object.keys(BRAND_LOGOS).sort()} />,
};

/**
 * A logo drawn in one dark color, such as GitHub's or Linear's, takes its brand
 * color in the light theme and the text color in the dark theme, so it stays
 * visible on either background.
 */
export const SingleColorLogos: Story = {
  name: "Single-color logos",
  render: () => (
    <LogoGrid
      slugs={Object.entries(BRAND_LOGOS)
        .filter(([, logo]) => logo.ink)
        .map(([slug]) => slug)
        .sort()}
    />
  ),
};

/**
 * Products whose full-color logo loads from a public image host instead, such
 * as the Microsoft Office apps and HubSpot.
 */
export const HostedLogos: Story = {
  name: "Logos loaded from the web",
  render: () => <LogoGrid slugs={Object.keys(OFFICIAL_LOGO_URL).sort()} />,
};

/** Google Workspace apps draw Google's own product logos, also loaded from the web. */
export const GoogleWorkspace: Story = {
  name: "Google Workspace",
  render: () => <LogoGrid slugs={Object.keys(GOOGLE_SERVICE_LOGOS).sort()} />,
};
