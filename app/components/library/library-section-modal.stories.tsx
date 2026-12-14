import { useState, type ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Pin, Store, Trash2 } from "lucide-react";
import { fn } from "storybook/test";

import { Button } from "~/components/ui/atoms/button";
import { LibraryCard, TagsCell } from "~/components/ui/molecules/library-card";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { cardArt } from "~/utils/card-art";

import { LIBRARY_CARD_ACTIONS_CLASS, LibraryRowMenu } from "./library-row-menu";
import { LibrarySectionModal } from "./library-section-modal";

type Item = { id: string; name: string; blurb: string; tags: string[]; runs: number };

const NAMES = [
  "Support Triage",
  "Contract Reviewer",
  "Renewal Risk Analyst",
  "Invoice Sweep",
  "Refund Triage",
  "Policy Explainer",
  "Onboarding Guide",
  "Release Notes Writer",
  "Vendor Screener",
  "Churn Watcher",
];

function items(count: number): Item[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `agent-${i}`,
    name: NAMES[i % NAMES.length],
    blurb: "Reads every new ticket, tags it and drafts a first reply for the on-call agent.",
    tags: ["support", "triage"],
    runs: 120 - i * 3,
  }));
}

/** The library cards, with the same "..." menu the routes give them. */
function cardRenderer(onDelete: (item: Item) => void) {
  return function renderCard(item: Item) {
    return (
      <LibraryCard
        key={item.id}
        art={cardArt(item.id, "agent-chat", "banner")}
        name={item.name}
        blurb={item.blurb}
        meta={<TagsCell tags={item.tags} />}
        trayLeading="you"
        trayTrailing={`${item.runs} runs`}
        headerTrailing={
          <span className={LIBRARY_CARD_ACTIONS_CLASS}>
            <LibraryRowMenu
              label={`${item.name} actions`}
              items={[
                { icon: Pin, label: "Pin", onClick: () => {} },
                { icon: Store, label: "List on Marketplace", onClick: () => {} },
                { icon: Trash2, label: "Delete", onClick: () => onDelete(item), danger: true },
              ]}
            />
          </span>
        }
      />
    );
  };
}

function renderList(rows: Item[]) {
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map((row) => (
        <li
          key={row.id}
          className="flex items-center justify-between border-b border-solid border-[var(--border-subtle)] px-5 py-3 text-body text-[var(--text-primary)]"
        >
          {row.name}
          <span className="text-small tabular-nums text-[var(--text-secondary)]">{row.runs} runs</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Owns `open` so Escape and the close button really close, and View all
 * reopens; a card's Delete opens the confirm on top of the modal, as in the
 * libraries.
 */
function Demo(props: ComponentProps<typeof LibrarySectionModal<Item>>) {
  const [open, setOpen] = useState(props.open);
  const [pendingDelete, setPendingDelete] = useState<Item | null>(null);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        View all
      </Button>
      <LibrarySectionModal
        {...props}
        open={open}
        renderCard={cardRenderer(setPendingDelete)}
        onClose={() => {
          setOpen(false);
          props.onClose();
        }}
      />
      {pendingDelete ? (
        <ConfirmDialog
          open
          onOpenChange={(next) => {
            if (!next) setPendingDelete(null);
          }}
          tone="destructive"
          title="Delete agent"
          description={`Delete ${pendingDelete.name}? This permanently removes the published agent and any chats pinned to it. This can't be undone.`}
          confirmLabel="Delete agent"
          onConfirm={() => setPendingDelete(null)}
        />
      ) : null}
    </>
  );
}

const meta = {
  title: "Features/Library/LibrarySectionModal",
  component: LibrarySectionModal<Item>,
  render: (args) => <Demo {...args} />,
  args: {
    open: true,
    title: "Organization",
    items: items(12),
    renderCard: cardRenderer(() => {}),
    renderList,
    onClose: fn(),
    viewStorageKey: "storybook.library-section-modal.view",
  },
} satisfies Meta<typeof LibrarySectionModal<Item>>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Grid: Story = {};

/** More than a page: the rest reveals on scroll, then the server is asked for more. */
export const Paged: Story = {
  args: { title: "Community", items: items(30), total: 64, serverHasMore: true, onLoadMore: fn() },
};
