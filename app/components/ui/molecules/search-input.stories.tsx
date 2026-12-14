import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";

import { SearchInput } from "./search-input";

const meta = {
  title: "Molecules/SearchInput",
  component: SearchInput,
  args: { "aria-label": "Search workflows", placeholder: "Search workflows…" },
  argTypes: {
    size: { control: "inline-radio", options: ["sm", "md", "lg"] },
    debounce: { control: "number" },
    disabled: { control: "boolean" },
  },
  decorators: [
    (Story) => (
      <div className="w-[360px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SearchInput>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

function Controlled() {
  const [q, setQ] = useState("refund");
  return (
    <div className="flex flex-col gap-2">
      <SearchInput aria-label="Search runs" placeholder="Search runs…" value={q} onValueChange={setQ} debounce={300} />
      <p className="text-small text-[var(--text-muted)]">Query (300ms debounce): {q || "-"}</p>
    </div>
  );
}

/** Controlled and debounced, as the Runs filter bar uses it. Escape or the X clears at once. */
export const ControlledDebounced: Story = { render: () => <Controlled /> };

function Gallery() {
  return (
    <div className="flex flex-col gap-4">
      <SearchInput size="sm" aria-label="Search the dataroom" placeholder="Search the dataroom" />
      <SearchInput size="sm" aria-label="Search agents" defaultValue="support" />
      <SearchInput aria-label="Search workflows" placeholder="Search workflows…" />
      <SearchInput aria-label="Search workflows" defaultValue="Renewal risk" />
      <SearchInput
        aria-label="Search session logs (applies on Enter)"
        defaultValue="refund"
        trailing={
          <kbd
            aria-hidden
            className="shrink-0 rounded-[6px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-1.5 font-mono tracking-mono text-[11px] font-normal leading-4 text-[var(--text-muted)]"
          >
            Enter
          </kbd>
        }
      />
      <SearchInput size="lg" aria-label="Search members" placeholder="Search by name or email" />
      <SearchInput size="lg" aria-label="Search members" defaultValue="ana@acme.test" />
      <SearchInput aria-label="Search workflows" placeholder="Search workflows…" disabled />
    </div>
  );
}

/** sm (pickers), md (toolbars), lg (page search), each empty and filled, plus a trailing hint and disabled. */
export const AllSizes: Story = { render: () => <Gallery /> };

export const AllSizesDark: Story = { render: () => <Gallery />, globals: { theme: "dark" } };
