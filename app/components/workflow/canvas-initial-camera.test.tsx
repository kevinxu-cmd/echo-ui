import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { WorkflowCanvas } from "./canvas";
import { fitView, visibleViewportStrip } from "./canvas-coords";
import type { CanvasGraph } from "./canvas-model";
import { useWorkflowCanvasReducer } from "./canvas-state";
import { useWorkflowGraphActions } from "./use-workflow-graph-actions";
import {
  WORKFLOW_PALETTE_GUTTER_PX,
  WORKFLOW_PALETTE_WIDTH_PX,
} from "./palette-sidebar";

const VIEWPORT_W = 1200;
const VIEWPORT_H = 700;

/**
 * jsdom lays nothing out, so every element measures 0 and the canvas would skip
 * seeding its camera. Report a fixed viewport instead - the fit math only needs
 * a width and a height.
 */
let clientWidthSpy: PropertyDescriptor | undefined;
let clientHeightSpy: PropertyDescriptor | undefined;

beforeAll(() => {
  clientWidthSpy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  clientHeightSpy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => VIEWPORT_W,
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => VIEWPORT_H,
  });
});

afterAll(() => {
  if (clientWidthSpy) Object.defineProperty(HTMLElement.prototype, "clientWidth", clientWidthSpy);
  if (clientHeightSpy) Object.defineProperty(HTMLElement.prototype, "clientHeight", clientHeightSpy);
});

/** A graph parked away from the world center - the case a centered camera misses. */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: 20_400, y: 20_050, definitions: [] }],
  agents: [
    { id: "a1", x: 20_700, y: 20_050 },
    { id: "a2", x: 21_000, y: 20_400 },
  ],
  humans: [],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "a1" },
    { id: "e2", fromKind: "agent", fromId: "a1", toKind: "agent", toId: "a2" },
  ],
};

function Harness({ graph, autoCenterOnMount }: { graph: CanvasGraph; autoCenterOnMount: boolean }) {
  const store = useWorkflowCanvasReducer(graph);
  const graphActions = useWorkflowGraphActions(store);
  return (
    <WorkflowCanvas
      store={store}
      graphActions={graphActions}
      autoCenterOnMount={autoCenterOnMount}
    />
  );
}

function worldTransform(container: HTMLElement): string {
  const viewport = container.querySelector<HTMLElement>("[aria-label^='Workflow canvas']");
  const world = viewport?.firstElementChild as HTMLElement | null;
  return world?.style.transform ?? "";
}

/**
 * The palette drawer opens with the canvas and floats above it, so the fit
 * camera frames the graph in the strip the drawer leaves free rather than in
 * the raw viewport. jsdom never lays the drawer out, so its measured width
 * stays the exported fallback.
 */
const PALETTE_OCCLUSION_PX = WORKFLOW_PALETTE_WIDTH_PX + WORKFLOW_PALETTE_GUTTER_PX;

function expectedTransform(graph: CanvasGraph, viewportW = VIEWPORT_W) {
  const strip = visibleViewportStrip(viewportW, PALETTE_OCCLUSION_PX);
  const camera = fitView(
    [...graph.triggers, ...graph.agents, ...(graph.humans ?? [])],
    strip.width,
    VIEWPORT_H,
    { offsetX: strip.offsetX },
  );
  return `translate(${camera.pan.x}px, ${camera.pan.y}px) scale(${camera.zoom})`;
}

describe("WorkflowCanvas initial camera", () => {
  it("opens fitted to the graph rather than centered on the world", async () => {
    const { container } = render(<Harness graph={GRAPH} autoCenterOnMount />);

    await waitFor(() => expect(worldTransform(container)).toBe(expectedTransform(GRAPH)));
  });

  it("leaves the preserved camera alone on later mounts", async () => {
    const { container } = render(<Harness graph={GRAPH} autoCenterOnMount={false} />);

    // The store's own initial camera (identity) must survive: a remount after a
    // save or version switch restores where the user was, it does not re-fit.
    await waitFor(() => expect(worldTransform(container)).toBe("translate(0px, 0px) scale(1)"));
  });

  it("falls back to the world center for an empty graph", async () => {
    const empty: CanvasGraph = { triggers: [], agents: [], humans: [], edges: [] };
    const { container } = render(<Harness graph={empty} autoCenterOnMount />);

    await waitFor(() => expect(worldTransform(container)).toBe(expectedTransform(empty)));
  });

  it("does not move the graph when the palette drawer is toggled", async () => {
    // The drawer floats above the canvas instead of taking width from it, so
    // collapsing (or reopening) it must leave the camera exactly where it was -
    // no sideways jump of every node under the user's cursor.
    const user = userEvent.setup();
    const { container } = render(<Harness graph={GRAPH} autoCenterOnMount />);
    await waitFor(() => expect(worldTransform(container)).toBe(expectedTransform(GRAPH)));
    const fitted = worldTransform(container);

    await user.click(screen.getByRole("button", { name: "Collapse palette" }));
    expect(worldTransform(container)).toBe(fitted);

    await user.click(screen.getByRole("button", { name: "Expand palette" }));
    expect(worldTransform(container)).toBe(fitted);
  });
});
