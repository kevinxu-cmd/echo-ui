import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { ContextMenu, type ContextMenuPoint } from "~/components/ui/molecules/context-menu";
import { DataroomBackgroundMenuItems } from "./dataroom-context-menu";
import { STORY_FOLDERS } from "./dataroom-story-fixtures";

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
        Right-click the empty grid
      </div>
      {point ? (
        <ContextMenu key={`${point.x},${point.y}`} point={point} onClose={() => setPoint(null)} label="Add to the Dataroom">
          <DataroomBackgroundMenuItems
            folder={STORY_FOLDERS[0]!}
            uploadFolder={null}
            onResourceAction={() => {}}
            onCrawl={() => {}}
            onConnect={() => {}}
          />
        </ContextMenu>
      ) : null}
    </>
  );
}

const meta = {
  title: "Features/Dataroom/DataroomBackgroundMenu",
  parameters: { docs: { story: { height: 320 } } },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** What a right-click on empty grid space offers inside a folder: its add actions, then the sources. */
export const RightClick: Story = { render: () => <RightClickArea /> };
