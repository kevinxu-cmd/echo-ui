import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { EyeOff, Pencil, Plus, Trash2 } from "lucide-react";

import { ContextMenu, type ContextMenuPoint } from "./context-menu";
import { MenuItem, MenuLabel } from "./menu";

const meta = {
  title: "Molecules/ContextMenu",
  component: ContextMenu,
} satisfies Meta<typeof ContextMenu>;
export default meta;

type Story = StoryObj<typeof meta>;

function RightClickArea() {
  const [point, setPoint] = useState<ContextMenuPoint | null>(null);
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        onContextMenu={(event) => {
          event.preventDefault();
          setPoint({ x: event.clientX, y: event.clientY });
        }}
        className="flex h-40 w-80 items-center justify-center rounded-[12px] border border-dashed border-[var(--border-default)] text-small text-[var(--text-muted)]"
      >
        Right-click here
      </div>
      {point ? (
        <ContextMenu key={`${point.x},${point.y}`} point={point} onClose={() => setPoint(null)} label="Agent actions">
          <MenuLabel>Booking Advice Drafter · v3</MenuLabel>
          <MenuItem icon={<Plus aria-hidden />} shortcut="↵">
            Add to canvas
          </MenuItem>
          <MenuItem icon={<Pencil aria-hidden />}>Edit agent</MenuItem>
          <MenuItem icon={<EyeOff aria-hidden />}>Hide from panel</MenuItem>
          <MenuItem destructive icon={<Trash2 aria-hidden />}>
            Delete…
          </MenuItem>
        </ContextMenu>
      ) : null}
    </>
  );
}

/** Opens at the pointer; a second right-click moves it, Escape or a click outside closes it. */
export const AtPointer: Story = {
  args: { point: { x: 0, y: 0 }, onClose: () => {}, label: "Agent actions", children: null },
  render: () => <RightClickArea />,
};
