import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowCanvasMinimap } from "./canvas-minimap";
import { CANVAS_WORLD_PX } from "./canvas-model";
import { STORY_GRAPH } from "./workflow-story-fixtures";

const VIEWPORT = { w: 800, h: 480 };
// Centers the graph, which spans from the trigger to 600px right of it.
const PAN = { x: VIEWPORT.w / 2 - (CANVAS_WORLD_PX / 2 + 300), y: VIEWPORT.h / 2 - CANVAS_WORLD_PX / 2 };

function Minimap({ unreachable = false }: { unreachable?: boolean }) {
  const [pan, setPan] = useState(PAN);
  return (
    <div className="relative h-[220px] w-[320px] rounded-[12px] bg-[var(--bg-tertiary)]">
      <WorkflowCanvasMinimap
        triggers={STORY_GRAPH.triggers}
        agents={STORY_GRAPH.agents}
        humans={STORY_GRAPH.humans ?? []}
        fileUploads={STORY_GRAPH.fileUploads ?? []}
        camera={{ pan, zoom: 1 }}
        viewportSize={VIEWPORT}
        unreachableAgentIds={unreachable ? new Set(["billing"]) : undefined}
        onPanChange={setPan}
      />
    </div>
  );
}

const meta = {
  title: "Features/Workflow/CanvasMinimap",
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** The whole graph in miniature, with the visible part framed; drag in it to pan the canvas. */
export const Default: Story = { render: () => <Minimap /> };

/** A node nothing leads to is drawn faded. */
export const Unreachable: Story = { render: () => <Minimap unreachable /> };
