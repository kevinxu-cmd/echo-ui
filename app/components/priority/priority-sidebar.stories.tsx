import type { Meta, StoryObj } from "@storybook/react-vite";

import { setPriorityPayload } from "~/lib/priority-store";
import type { PriorityItem } from "~/lib/priority-types";
import { PrioritySidebar } from "./priority-sidebar";

const MIN = 60_000;

function item(over: Partial<PriorityItem> & Pick<PriorityItem, "id" | "group" | "kind" | "title">): PriorityItem {
  return { href: "#", at: Date.now() - 12 * MIN, ...over };
}

const ITEMS: PriorityItem[] = [
  item({ id: "run:r1", group: "workflow", kind: "waiting", title: "Refund approvals", runId: "r1", createdBy: "Sam Ortega" }),
  item({ id: "run:r2", group: "workflow", kind: "failed", title: "Invoice intake", runId: "r2", at: Date.now() - 3 * 60 * MIN }),
  item({ id: "chat:c1", group: "chats", kind: "severeDrift", title: "Renewal pricing questions" }),
  item({ id: "chat:c2", group: "chats", kind: "assistantRefusal", title: "Vendor contract summary", at: Date.now() - 40 * MIN }),
  item({ id: "doc:d1", group: "documents", kind: "imageReview", title: "Northwind shipping label.png" }),
];

function Sidebar({ items }: { items: PriorityItem[] }) {
  setPriorityPayload({ items, workflowStatuses: {} });
  return <PrioritySidebar />;
}

const meta = {
  title: "Features/Priority/PrioritySidebar",
  component: PrioritySidebar,
  decorators: [
    (Story) => (
      <div className="flex h-[520px] w-[280px] flex-col rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PrioritySidebar>;
export default meta;

type Story = StoryObj<typeof meta>;

/** What needs you, grouped: runs waiting or failed, chats that drifted or refused, images to review. */
export const Default: Story = { render: () => <Sidebar items={ITEMS} /> };

/** Nothing needs you. */
export const Empty: Story = { render: () => <Sidebar items={[]} /> };
