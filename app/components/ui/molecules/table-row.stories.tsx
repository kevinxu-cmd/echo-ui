import type { Meta, StoryObj } from "@storybook/react-vite";

import { TABLE_ROW_FOCUS_CLASS, TableRow } from "./table-row";

const meta = {
  title: "Molecules/TableRow",
  component: TableRow,
  parameters: { layout: "padded" },
} satisfies Meta<typeof TableRow>;
export default meta;

type Story = StoryObj<typeof meta>;

const GRID =
  "grid w-full grid-cols-[1.5rem_minmax(10rem,1.4fr)_minmax(8rem,1fr)_minmax(4.5rem,0.6fr)] items-center gap-x-3 px-4";

function Cells({ name, tags, runs }: { name: string; tags: string; runs: string }) {
  return (
    <div className={`${GRID} pointer-events-none relative z-10 py-3`}>
      <span aria-hidden />
      <span className="truncate text-body font-medium leading-[1.4] text-[var(--text-primary)]">
        {name}
      </span>
      <span className="truncate text-small font-medium text-[var(--text-secondary)]">{tags}</span>
      <span className="truncate text-small font-medium tabular-nums text-[var(--text-secondary)]">
        {runs}
      </span>
    </div>
  );
}

/** Hover a row: the surface insets and rounds while the rules stay edge to edge. */
export const Default: Story = {
  args: { children: null },
  render: () => (
    <div className="rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <TableRow id="story-row-1">
        <Cells name="Compliance Reviewer" tags="legal, internal" runs="1,284" />
      </TableRow>
      <TableRow id="story-row-2">
        <Cells name="Research Assistant" tags="research" runs="946" />
      </TableRow>
      <TableRow id="story-row-3" divider={false}>
        <Cells name="Inbox Triage" tags="ops" runs="612" />
      </TableRow>
    </div>
  ),
};

/** An overlay link makes the whole row its hit target, with a matching focus ring. Tab to a row to see it. */
export const WithOverlayLink: Story = {
  args: { children: null },
  render: () => (
    <div className="rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <TableRow>
        <a href="#agent" aria-label="View agent Market Brief Writer" className={TABLE_ROW_FOCUS_CLASS} />
        <Cells name="Market Brief Writer" tags="finance, daily" runs="418" />
      </TableRow>
      <TableRow divider={false}>
        <a href="#agent" aria-label="View agent PR Escalation" className={TABLE_ROW_FOCUS_CLASS} />
        <Cells name="PR Escalation" tags="-" runs="97" />
      </TableRow>
    </div>
  ),
};

/** `footer` hangs expandable detail below the row, outside the hover surface. */
export const WithFooter: Story = {
  args: { children: null },
  render: () => (
    <div className="rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      <TableRow
        footer={
          <div className="bg-[var(--bg-secondary)] px-4 py-2 text-small text-[var(--text-secondary)]">
            v3 · v2 · v1
          </div>
        }
      >
        <Cells name="Compliance Reviewer" tags="legal" runs="1,284" />
      </TableRow>
    </div>
  ),
};
