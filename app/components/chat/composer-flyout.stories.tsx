import { useRef, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "~/components/ui/atoms/button";
import { Flyout } from "./composer-flyout";

function Example() {
  const anchorRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(true);
  return (
    <div className="flex h-[280px] w-[560px] flex-col justify-end">
      <div
        ref={anchorRef}
        className="flex w-full items-center justify-between rounded-[16px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-4 py-3"
      >
        <span className="text-body text-[var(--text-muted)]">Ask anything</span>
        <Button size="sm" variant="secondary" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Open"}
        </Button>
      </div>
      <Flyout anchorRef={anchorRef} panelRef={panelRef} open={open} align="above" width={320} role="dialog" label="Example panel">
        <div className="p-3 text-small text-[var(--text-secondary)]">
          A panel growing out of the composer card, sitting on its top edge.
        </div>
      </Flyout>
    </div>
  );
}

const meta = {
  title: "Features/Chat/ComposerFlyout",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The portalled panel the composer's popovers share, opened above the composer card. */
export const Above: Story = { render: () => <Example /> };
