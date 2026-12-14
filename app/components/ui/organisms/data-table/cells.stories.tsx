import type { Meta, StoryObj } from "@storybook/react-vite";
import { IdentityCell, TextCell, NumberCell, DateCell, LibraryDateCell, MonoCell, EmptyValue, ScoreCell, StatusCell, TagsCell, IconsCell, PersonCell } from "./cells";

const meta = {
  title: "Organisms/DataTable/Cells",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** `IdentityCell`: the name in bold, with a muted line below. */
export const Identity: Story = {
  render: () => (
    <IdentityCell
      title="Support Escalation"
      subtitle="Support Triage · 18 turns"
    />
  ),
};

/** `TextCell`: secondary text that truncates. */
export const Text: Story = {
  render: () => <TextCell>Chat initiated by user</TextCell>,
};

/** `NumberCell`: thousands separators and tabular figures. */
export const Number: Story = {
  render: () => <NumberCell value={1284} />,
};

// The empty variants are Storybook workbench states; Empty shows the dash in
// the docs.
export const NumberEmpty: Story = {
  tags: ["!docs"],
  render: () => <NumberCell value={null} />,
};

/** `DateCell`: the date, then the time in a muted color. */
export const Date: Story = {
  render: () => <DateCell iso="2026-08-28T14:02:00" />,
};

export const DateEmpty: Story = {
  tags: ["!docs"],
  render: () => <DateCell iso={null} />,
};

/** `LibraryDateCell`: the date alone. */
export const LibraryDate: Story = {
  // 1787875200000 = 2026-08-28T00:00:00Z. A literal, not `new Date(...)`:
  // this file's own `Date` story export shadows the global constructor.
  render: () => <LibraryDateCell ts={1787875200000} />,
};

export const LibraryDateEmpty: Story = {
  tags: ["!docs"],
  render: () => <LibraryDateCell ts={null} />,
};

/** `MonoCell`: monospaced, for IDs. */
export const Mono: Story = {
  render: () => <MonoCell>run_8f3a</MonoCell>,
};

/** `EmptyValue`: the dash every cell shows for a missing value. */
export const Empty: Story = {
  render: () => <EmptyValue />,
};

// Every basic cell on one canvas, for the Storybook workbench. The docs show
// each one on its own.
export const AllCells: Story = {
  tags: ["!docs"],
  render: () => (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="text-small text-[var(--text-muted)]">IdentityCell</span>
        <IdentityCell
          title="Support Escalation"
          subtitle="Support Triage · 18 turns"
        />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-small text-[var(--text-muted)]">TextCell</span>
        <TextCell>Chat initiated by user</TextCell>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-small text-[var(--text-muted)]">NumberCell</span>
        <NumberCell value={1284} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-small text-[var(--text-muted)]">DateCell</span>
        <DateCell iso="2026-08-28T14:02:00" />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-small text-[var(--text-muted)]">LibraryDateCell</span>
        <LibraryDateCell ts={1787875200000} />
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-small text-[var(--text-muted)]">MonoCell</span>
        <MonoCell>run_8f3a</MonoCell>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-small text-[var(--text-muted)]">EmptyValue</span>
        <EmptyValue />
      </div>
    </div>
  ),
};

/** `ScoreCell` in each band, and with no score. */
export const Score: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <ScoreCell value={88} />
      <ScoreCell value={66} />
      <ScoreCell value={41} />
      <ScoreCell value={null} />
    </div>
  ),
};

/** `StatusCell` with a custom dot color, with the `success` and `danger` variants, and with no dot for a pending state. */
export const Status: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <StatusCell label="Running" dot="var(--accent-blue)" />
      <StatusCell label="Ready" variant="success" />
      <StatusCell label="Failed" variant="danger" />
      <StatusCell label="Pending" dot={null} />
    </div>
  ),
};

/** `TagsCell`: two tags, then a count for the rest. */
export const Tags: Story = {
  render: () => <TagsCell tags={["support", "billing", "tier-2"]} />,
};

/** `IconsCell`: three icons, then a count for the rest. */
export const Icons: Story = {
  render: () => (
    <IconsCell
      items={["A", "B", "C", "D"].map((k) => ({
        key: k,
        label: `Uses ${k}`,
        icon: <span className="text-[9px] font-semibold">{k}</span>,
      }))}
    />
  ),
};

/** `PersonCell`: initials, the name, and a date. */
export const Person: Story = {
  render: () => <PersonCell name="Dana Whitfield" date="Jul 13" />,
};
