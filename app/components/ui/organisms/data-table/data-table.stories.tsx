import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { ScrollText } from "lucide-react";
import { createMemoryRouter, RouterProvider } from "react-router";

import { Button } from "~/components/ui/atoms/button";
import { TagsCell } from "~/components/ui/molecules/library-card";
import { DateCell, IdentityCell, NumberCell } from "./cells";
import { DataTable } from "./data-table";
import type { ColumnDef, TableSort } from "./types";

type Session = {
  id: string;
  name: string;
  agent: string;
  status: string;
  turns: number;
  updatedAt: string;
  tags: string[];
};

const SESSIONS: Session[] = [
  { id: "1", name: "Refund escalation walkthrough", agent: "Support Triage", status: "Succeeded", turns: 12, updatedAt: "2026-08-28T14:02:00", tags: ["support", "billing"] },
  { id: "2", name: "Onboarding checklist review", agent: "Onboarding Guide", status: "Succeeded", turns: 6, updatedAt: "2026-08-27T09:41:00", tags: ["onboarding"] },
  { id: "3", name: "Invoice dispute investigation", agent: "Support Triage", status: "Waiting", turns: 21, updatedAt: "2026-08-27T08:15:00", tags: ["support", "billing", "priority"] },
  { id: "4", name: "API integration troubleshoot", agent: "Dev Assist", status: "Failed", turns: 4, updatedAt: "2026-08-26T17:30:00", tags: ["dev"] },
  { id: "5", name: "Password reset flow", agent: "Support Triage", status: "Succeeded", turns: 3, updatedAt: "2026-08-26T11:12:00", tags: ["support"] },
  { id: "6", name: "Contract renewal summary", agent: "Sales Copilot", status: "Succeeded", turns: 9, updatedAt: "2026-08-25T16:04:00", tags: ["sales"] },
  { id: "7", name: "Shipping delay follow-up", agent: "Support Triage", status: "Waiting", turns: 15, updatedAt: "2026-08-24T13:50:00", tags: ["support", "logistics"] },
  { id: "8", name: "Feature request triage", agent: "Product Copilot", status: "Succeeded", turns: 7, updatedAt: "2026-08-23T10:22:00", tags: ["product"] },
];

const columns: ColumnDef<Session>[] = [
  {
    key: "name",
    label: "Session",
    width: "minmax(220px,2fr)",
    compare: (a, b) => a.name.localeCompare(b.name),
    cell: (row) => <IdentityCell title={row.name} subtitle={row.agent} />,
  },
  {
    key: "status",
    label: "Status",
    width: "140px",
    compare: (a, b) => a.status.localeCompare(b.status),
    cell: (row) => <span className="text-small font-medium text-[var(--text-secondary)]">{row.status}</span>,
  },
  {
    key: "turns",
    label: "Turns",
    width: "80px",
    align: "end",
    firstDir: "desc",
    compare: (a, b) => a.turns - b.turns,
    cell: (row) => <NumberCell value={row.turns} />,
  },
  {
    key: "updatedAt",
    label: "Updated",
    width: "160px",
    firstDir: "desc",
    compare: (a, b) => a.updatedAt.localeCompare(b.updatedAt),
    cell: (row) => <DateCell iso={row.updatedAt} />,
  },
  {
    key: "tags",
    label: "Tags",
    width: "1fr",
    sortable: false,
    cell: (row) => <TagsCell tags={row.tags} />,
  },
];

// DataTable renders a react-router <Link> for navigate-kind activation, so it
// needs a router in context.
const withRouter: Decorator = (Story) => {
  const router = createMemoryRouter([{ path: "*", element: <Story /> }], {
    initialEntries: ["/audit-logs"],
  });
  return <RouterProvider router={router} />;
};

const meta = {
  title: "Organisms/DataTable",
  decorators: [withRouter],
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

function PlaygroundTable({ container }: { container?: "page" | "card" }) {
  const [sort, setSort] = useState<TableSort>({ key: "updatedAt", dir: "desc" });
  const [selected, setSelected] = useState<Set<string>>(new Set(["1", "3"]));

  return (
    <DataTable<Session>
      rows={SESSIONS}
      rowKey={(row) => row.id}
      columns={columns}
      ariaLabel="Sessions"
      container={container}
      sort={sort}
      onSortChange={setSort}
      activate={{ kind: "navigate", to: (row) => `/audit-logs/${row.id}`, ariaLabel: (row) => row.name }}
      activeRowKey="3"
      selectable
      selected={selected}
      onSelectedChange={setSelected}
      bulkActions={[
        { label: "Archive", onAction: (keys) => console.log("archive", keys) },
        { label: "Delete", destructive: true, onAction: (keys) => console.log("delete", keys) },
      ]}
      footer={<span>{SESSIONS.length} sessions</span>}
    />
  );
}

export const Playground: Story = {
  render: () => (
    <div className="w-[900px]">
      <PlaygroundTable />
    </div>
  ),
};

export const Card: Story = {
  render: () => (
    <div className="w-[900px]">
      <PlaygroundTable container="card" />
    </div>
  ),
};

/** No rows: the empty state sits in the table's one full-width row. */
export const Empty: Story = {
  render: () => (
    <div className="w-[900px]">
      <DataTable<Session>
        rows={[]}
        rowKey={(row) => row.id}
        columns={columns}
        ariaLabel="Sessions"
        sort={{ key: "updatedAt", dir: "desc" }}
        onSortChange={() => {}}
        activate={{ kind: "navigate", to: (row) => `/audit-logs/${row.id}`, ariaLabel: (row) => row.name }}
        empty={{
          icon: <ScrollText strokeWidth={1.5} aria-hidden />,
          title: "No sessions yet",
          body: "Sessions appear here once someone chats with an agent.",
          cta: <Button size="sm">Start a chat</Button>,
        }}
      />
    </div>
  ),
};
