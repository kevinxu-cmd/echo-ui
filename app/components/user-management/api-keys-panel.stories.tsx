import type { Meta, StoryObj } from "@storybook/react-vite";

import { ApiKeysPanel } from "./api-keys-panel";

// The panel reads and creates keys through /api/api-keys; answer both from here.
if (typeof window !== "undefined") {
  const original = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) !== "/api/api-keys") return original(input as RequestInfo, init);
    if (init?.method === "POST") {
      const { name } = JSON.parse(String(init.body)) as { name: string };
      return Promise.resolve(
        Response.json({
          ok: true,
          data: {
            id: "k2",
            name,
            key_prefix: "em_live_9c1d",
            raw_key: "em_live_9c1d4b7e0f2a6c8d1e3f5a7b9c0d2e4f",
            created_at: new Date().toISOString(),
          },
        }),
      );
    }
    return Promise.resolve(Response.json({ ok: true, data: { items: [] } }));
  }) as typeof window.fetch;
}

const meta = {
  title: "Features/UserManagement/ApiKeysPanel",
  component: ApiKeysPanel,
  decorators: [
    (Story) => (
      <div className="max-w-[720px] p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ApiKeysPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** No keys yet. Create one to see the one-time reveal dialog and its warning. */
export const Empty: Story = {};
