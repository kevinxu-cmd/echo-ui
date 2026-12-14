import type { Meta, StoryObj } from "@storybook/react-vite";
import { MemoryRouter } from "react-router";

import { McpCatalog, useMcpEnabledTools, type McpToolItem } from "./mcp-catalog";

const ITEMS: McpToolItem[] = [
  {
    id: "web_search",
    group: "built-in",
    name: "Web search",
    description: "Search the public web and cite the pages it read.",
    requiresConfig: false,
    available: true,
    authKind: "none",
    connected: false,
    connectionProvider: null,
    actions: [],
  },
  {
    id: "github",
    group: "mcp-server",
    name: "GitHub",
    description: "Read issues, pull requests and files from your repositories.",
    requiresConfig: true,
    configFields: [
      { key: "token", label: "Personal access token", placeholder: "ghp_…", secret: true },
      { key: "org", label: "Organization", placeholder: "acme" },
    ],
    available: true,
    authKind: "fields",
    connected: false,
    connectionProvider: null,
    actions: [],
  },
  {
    id: "postgres",
    group: "mcp-server",
    name: "Postgres",
    description: "Run read-only queries against a database.",
    requiresConfig: false,
    available: false,
    authKind: "none",
    connected: false,
    connectionProvider: null,
    actions: [],
  },
];

function CatalogDemo() {
  const enabledState = useMcpEnabledTools(["web_search"]);
  return (
    <MemoryRouter>
      <div className="h-[640px] w-[520px]">
        <McpCatalog items={ITEMS} toolConnections={[]} isOrgAdmin enabledState={enabledState} />
      </div>
    </MemoryRouter>
  );
}

const meta = {
  title: "Features/Agent/McpCatalog",
  component: CatalogDemo,
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof CatalogDemo>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Turn on GitHub to open its inline credentials form. */
export const Default: Story = {};
