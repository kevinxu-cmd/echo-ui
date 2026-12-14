import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { ResizeHandle } from "./resize-handle";

/** A panel that keeps its width the way the workflow drawer and the nav sidebar do. */
function ResizablePanel({ edge, collapsible }: { edge: "left" | "right"; collapsible: boolean }) {
  const [kept, setKept] = useState(280);
  const [preview, setPreview] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const width = preview ?? kept;
  return (
    <div className={`flex h-[320px] w-[640px] ${edge === "left" ? "justify-end" : "justify-start"}`}>
      <div
        className="relative h-full shrink-0 rounded-[12px] border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] p-4"
        style={{ width: collapsed ? 48 : width }}
      >
        <p className="truncate text-small text-[var(--text-secondary)]">
          {collapsed ? "" : `${width}px - drag the ${edge} edge, or focus it and use the arrow keys`}
        </p>
        <ResizeHandle
          edge={edge}
          width={width}
          min={200}
          max={480}
          label="Resize panel"
          tooltip={collapsible ? "Drag to resize or collapse. Double-click to reset." : "Drag to resize. Double-click to reset."}
          onResize={setPreview}
          onResizeEnd={(next) => {
            if (next != null) setKept(next);
            setPreview(null);
          }}
          onDoubleClick={() => {
            setCollapsed(false);
            setKept(280);
          }}
          collapse={collapsible ? { collapsed, width: 48, onChange: setCollapsed } : undefined}
        />
      </div>
    </div>
  );
}

const meta = {
  title: "Molecules/ResizeHandle",
  component: ResizablePanel,
  args: { edge: "right", collapsible: false },
  argTypes: {
    edge: { control: "inline-radio", options: ["left", "right"] },
    collapsible: { control: "boolean" },
  },
} satisfies Meta<typeof ResizablePanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** The nav sidebar's edge: 200-480px, kept on release. */
export const Default: Story = {};

/** The workflow drawer's edge: it sits on the left and grows the panel leftward. */
export const LeftEdge: Story = { args: { edge: "left" } };

/** Below 200px the panel collapses to a 48px rail mid-drag; dragging back out reopens it. */
export const Collapsible: Story = { args: { collapsible: true } };
