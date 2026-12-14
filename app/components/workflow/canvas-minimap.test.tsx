import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { WorkflowCanvasMinimap } from "./canvas-minimap";
import { CANVAS_WORLD_PX } from "./canvas-model";

const C = CANVAS_WORLD_PX / 2;

function viewportRect(): { x: number; y: number; w: number; h: number } {
  const rects = screen.getByRole("img", { name: "Canvas minimap" }).querySelectorAll("rect");
  const last = rects[rects.length - 1]!;
  const n = (name: string) => Number(last.getAttribute(name));
  return { x: n("x"), y: n("y"), w: n("width"), h: n("height") };
}

function renderMinimap(zoom: number) {
  // A small three-node graph, with the camera centred on it.
  const viewportSize = { w: 1200, h: 700 };
  render(
    <WorkflowCanvasMinimap
      triggers={[{ id: "t1", x: C, y: C, configured: true, definitions: [] }]}
      agents={[
        { id: "a1", x: C + 300, y: C, assigned: true, libraryName: "A" },
        { id: "a2", x: C + 600, y: C, assigned: true, libraryName: "B" },
      ]}
      humans={[]}
      fileUploads={[]}
      camera={{ zoom, pan: { x: viewportSize.w / 2 - (C + 300) * zoom, y: viewportSize.h / 2 - C * zoom } }}
      viewportSize={viewportSize}
      onPanChange={() => {}}
    />,
  );
}

describe("WorkflowCanvasMinimap", () => {
  it("keeps the viewport rectangle inside the minimap when the screen shows more than the graph", () => {
    renderMinimap(0.5);
    const rect = viewportRect();
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.y).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.w).toBeLessThanOrEqual(180);
    expect(rect.y + rect.h).toBeLessThanOrEqual(120);
  });

  it("still frames the graph when zoomed in on part of it", () => {
    renderMinimap(2);
    const rect = viewportRect();
    // The viewport is a small window inside the frame, not the whole minimap.
    expect(rect.w).toBeLessThan(180 / 2);
    expect(rect.x).toBeGreaterThan(0);
  });
});
