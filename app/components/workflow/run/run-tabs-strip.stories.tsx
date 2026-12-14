import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Columns2 } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { RunTabsStrip, type RunPickerItem, type RunTabItem } from "./run-tabs-strip";

// Sublabels are the relative start times the product shows, fixed here so the
// stories never drift with the clock.
const TABS: RunTabItem[] = [
  { runId: "run-12", label: "Run 12", sublabel: "Just now", status: "running", streaming: true },
  { runId: "run-11", label: "Run 11", sublabel: "2h ago", status: "succeeded", streaming: false },
  { runId: "run-10", label: "Run 10", sublabel: "Yesterday", status: "failed", streaming: false },
];

// Older runs, which the plus button's menu offers to open.
const HISTORY: RunTabItem[] = [
  { runId: "run-9", label: "Run 9", sublabel: "Sep 22", status: "succeeded", streaming: false },
  { runId: "run-8", label: "Run 8", sublabel: "Sep 21", status: "rejected", streaming: false },
  { runId: "run-7", label: "Run 7", sublabel: "Sep 19", status: "cancelled", streaming: false },
];

const RECENT: RunPickerItem[] = HISTORY.map(({ runId, label, status }) => ({ runId, label, status }));

const meta = {
  title: "Features/Workflow/RunTabsStrip",
  component: RunTabsStrip,
  args: {
    tabs: TABS,
    activeRunId: "run-12",
    onActivate: () => {},
    onClose: () => {},
    picker: { recent: RECENT, emptyCopy: "No other runs yet.", onPick: () => {} },
  },
  argTypes: {
    tabs: { control: false },
    picker: { control: false },
    trailing: { control: false },
    onActivate: { control: false },
    onClose: { control: false },
  },
  decorators: [
    // The strip heads a run's panel, framed here with an empty body below it.
    (Story) => (
      <div className="max-w-[720px] overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
        <Story />
        <div className="h-12" />
      </div>
    ),
  ],
} satisfies Meta<typeof RunTabsStrip>;
export default meta;

type Story = StoryObj<typeof meta>;

/**
 * Three runs open, the newest still running. Click a tab to show its run, or
 * hover a tab and click its close button to close it. Click the plus button to
 * open an older run from the menu.
 */
export const Default: Story = {
  parameters: { docs: { story: { height: 192 } } },
  render: function OpenRuns() {
    const [tabs, setTabs] = useState(TABS);
    const [activeRunId, setActiveRunId] = useState<string | null>("run-12");

    function closeRun(runId: string) {
      const index = tabs.findIndex((tab) => tab.runId === runId);
      const rest = tabs.filter((tab) => tab.runId !== runId);
      setTabs(rest);
      if (runId === activeRunId) setActiveRunId(rest[Math.min(index, rest.length - 1)]?.runId ?? null);
    }

    function openRun(runId: string) {
      const run = HISTORY.find((item) => item.runId === runId);
      if (run != null && !tabs.some((tab) => tab.runId === runId)) setTabs([...tabs, run]);
      setActiveRunId(runId);
    }

    return (
      <RunTabsStrip
        tabs={tabs}
        activeRunId={activeRunId}
        onActivate={setActiveRunId}
        onClose={closeRun}
        picker={{
          recent: RECENT.filter((run) => !tabs.some((tab) => tab.runId === run.runId)),
          emptyCopy: "No other runs yet.",
          onPick: openRun,
        }}
      />
    );
  },
};

/**
 * The slot at the right edge holds a control for the open runs, such as the
 * Compare button, which shows two of them side by side.
 */
export const WithTrailing: Story = {
  name: "With a Compare button",
  args: {
    activeRunId: "run-11",
    trailing: (
      <Button variant="secondary" size="xs" className="mb-[3px]">
        <Columns2 className="size-3.5" strokeWidth={2} aria-hidden />
        Compare
      </Button>
    ),
  },
};

/** No run is open, so only the plus button shows. Click it to open a recent run. */
export const NoTabs: Story = {
  name: "No runs open",
  parameters: { docs: { story: { height: 192 } } },
  args: { tabs: [], activeRunId: null },
};

/** A workflow that has never run: the plus button's menu says so instead of listing runs. */
export const EmptyPicker: Story = {
  name: "Never run",
  parameters: { docs: { story: { height: 152 } } },
  args: {
    tabs: [],
    activeRunId: null,
    picker: { recent: [], emptyCopy: "This workflow has never run.", onPick: () => {} },
  },
};

/** When more runs are open than fit, the strip scrolls sideways instead of shrinking each tab. */
export const Overflowing: Story = {
  name: "More tabs than fit",
  args: {
    tabs: Array.from({ length: 12 }, (_, i) => ({
      runId: `run-${40 - i}`,
      label: `Run ${40 - i}`,
      sublabel: "Sep 24",
      status: "succeeded" as const,
      streaming: false,
    })),
    activeRunId: "run-40",
  },
};

// A single tab, for the Storybook canvas. The docs leave it out: Default shows
// the same tab among others.
export const OneTab: Story = {
  tags: ["!docs"],
  args: { tabs: [TABS[0]!] },
};
