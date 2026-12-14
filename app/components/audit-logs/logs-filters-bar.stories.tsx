import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";

import { LogsFiltersBar } from "./logs-filters-bar";

const NOW = new Date(2026, 8, 1, 12, 0, 0).getTime();

const withRouter: Decorator = (Story) => {
  const router = createMemoryRouter([{ path: "*", element: <Story /> }], {
    initialEntries: ["/audit-logs/chats"],
  });
  return <RouterProvider router={router} />;
};

const meta = {
  title: "Features/Logs/FiltersBar",
  component: LogsFiltersBar,
  decorators: [withRouter],
  args: {
    tab: "chats",
    pathname: "/audit-logs/chats",
    agentOptions: [
      { id: "agent-1", name: "Support Triage" },
      { id: "agent-2", name: "Contract Reader" },
    ],
    initialQ: "",
    initialAgentId: "",
    initialState: "",
    initialStatus: "",
    initialDateFrom: "",
    initialDateTo: "",
    currentSort: null,
    currentRunSort: null,
    onClearFilters: () => {},
    now: NOW,
    timeZone: "UTC",
  },
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof LogsFiltersBar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Chats: Story = {};

/** An applied query: the chip row reads it back and the field holds it. */
export const WorkflowsWithQuery: Story = {
  args: { tab: "workflows", pathname: "/audit-logs/workflows", initialQ: "refund" },
};
