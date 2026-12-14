import type { Meta, StoryObj } from "@storybook/react-vite";
import { Filter } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const meta = {
  title: "Molecules/Popover",
  component: Popover,
  decorators: [
    (Story) => (
      <div className="flex h-[260px] w-[420px] max-w-full justify-end p-4">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Popover>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A filter button that opens a panel of filters: a status and a start date. */
export const FilterPanel: Story = {
  render: () => (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="secondary" size="icon" aria-label="Filter">
          <Filter className="size-4" strokeWidth={2} aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[260px]" aria-label="Filters">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Status
            </span>
            <Select defaultValue="all">
              <SelectTrigger size="sm" aria-label="Run status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="waiting">Waiting</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label
              className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
              htmlFor="story-popover-from"
            >
              From
            </label>
            <input
              id="story-popover-from"
              type="date"
              defaultValue="2026-08-01"
              className="h-8 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 text-small font-medium text-[var(--text-primary)]"
            />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  ),
};
