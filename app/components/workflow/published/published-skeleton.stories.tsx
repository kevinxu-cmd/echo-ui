import type { Meta, StoryObj } from "@storybook/react-vite";

import { Skeleton } from "~/components/ui/atoms/skeleton";
import { GhostOutcomeStrip } from "./published-skeleton";

// The still (non-pulsing) Skeleton the Overview and Runs tabs use for empty figures.
const GhostBar = ({ className }: { className?: string }) => (
  <Skeleton pulse={false} shape="block" className={className} />
);

const meta = {
  title: "Features/Workflow/PublishedSkeleton",
  component: GhostOutcomeStrip,
} satisfies Meta<typeof GhostOutcomeStrip>;
export default meta;

type Story = StoryObj<typeof meta>;

// The label style of the Overview's reliability figures.
const LABEL_CLASS = "text-[10px] font-bold uppercase tracking-[0.06em] text-[var(--text-muted)]";

/**
 * The reliability figures on a published workflow's Overview before it has
 * ever run. Each figure is a placeholder that keeps the figure's shape, and
 * the line below says why they are empty.
 */
export const OnTheOverview: Story = {
  name: "On the Overview page",
  render: () => (
    <div className="flex max-w-[720px] flex-col gap-1.5">
      <div className="flex flex-wrap overflow-hidden rounded-[12px] bg-[var(--bg-secondary)]">
        {["Succeeds", "Typically takes", "Costs about"].map((label) => (
          <div
            key={label}
            className="min-w-[132px] flex-1 border-solid border-[var(--bg-tertiary)] px-3.5 py-3 [&:not(:first-child)]:border-l"
          >
            <p className={LABEL_CLASS}>{label}</p>
            <span className="mt-1 flex h-[28px] items-center">
              <GhostBar className="h-[18px] w-[72px]" />
            </span>
            <span className="mt-0.5 flex h-[14px] items-center">
              <GhostBar className="h-[8px] w-[92px]" />
            </span>
          </div>
        ))}
        <div className="min-w-[168px] flex-1 border-l border-solid border-[var(--bg-tertiary)] px-3.5 py-3">
          <p className={LABEL_CLASS}>Recent runs</p>
          <div className="mt-2">
            <GhostOutcomeStrip />
          </div>
          <span className="mt-1.5 flex h-[14px] items-center">
            <GhostBar className="h-[8px] w-[104px]" />
          </span>
        </div>
      </div>
      <p className="px-1 text-[11px] font-medium text-[var(--text-muted)]">
        Figures appear after the first run.
      </p>
    </div>
  ),
};

/**
 * The summary tiles on a published workflow's Runs page before its first run.
 * Each tile keeps its label, a placeholder stands in for the figure, and a
 * short line says why it is empty.
 */
export const OnTheRunsPage: Story = {
  name: "On the Runs page",
  render: () => (
    <div className="grid max-w-[720px] grid-cols-2 gap-2.5 sm:grid-cols-4">
      {[
        { label: "Total runs", detail: "none yet" },
        { label: "Success rate", detail: "no finished runs yet" },
        { label: "Median duration", detail: "no timings recorded" },
        { label: "Needs attention", detail: "nothing waiting" },
      ].map(({ label, detail }) => (
        <div
          key={label}
          className="flex min-w-0 flex-col gap-1 rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-4 py-3"
        >
          <p className="truncate text-small font-medium leading-4 text-[var(--text-muted)]">{label}</p>
          <span className="flex h-8 items-center">
            <GhostBar className="h-[22px] w-[84px]" />
          </span>
          <span className="text-[11px] font-medium text-[var(--text-muted)]">{detail}</span>
        </div>
      ))}
    </div>
  ),
};

/** Size a still `Skeleton` with `className` to match what it stands in for: a figure, a label, or a line of text. */
export const Bars: Story = {
  render: () => (
    <div className="flex w-[320px] flex-col gap-3 rounded-[12px] bg-[var(--bg-secondary)] p-4">
      <GhostBar className="h-6 w-20" />
      <GhostBar className="h-4 w-40" />
      <GhostBar className="h-3 w-full" />
    </div>
  ),
};

/** `GhostOutcomeStrip` stands in for the strip of recent run outcomes: 24 bars by default, or as many as `count` asks for. */
export const OutcomeStrip: Story = {
  render: () => (
    <div className="flex w-fit flex-col gap-4 rounded-[12px] bg-[var(--bg-secondary)] p-4">
      <GhostOutcomeStrip />
      <GhostOutcomeStrip count={12} />
    </div>
  ),
};
