/**
 * Auto-refocus when Canvas becomes the visible mode again.
 *
 * The reported bug: switching back to Canvas (or entering it) sometimes showed
 * empty space instead of the workflow. The canvas fits the graph once per page
 * load and then preserves the camera forever, so any change while it was hidden
 * left a camera aimed at nothing. These tests drive that exact flow - hide the
 * canvas, move the world underneath it, show it again - and assert the rescue
 * fires without ever overruling a camera that still frames the graph.
 */

import { act, render, waitFor } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { WorkflowCanvas } from "./canvas";
import {
  cameraCenteredOn,
  visibleNodeCount,
  visibleViewportStrip,
  type CanvasCamera,
} from "./canvas-coords";
import type { CanvasGraph } from "./canvas-model";
import { useWorkflowCanvasReducer } from "./canvas-state";
import { useWorkflowGraphActions } from "./use-workflow-graph-actions";
import { WORKFLOW_PALETTE_GUTTER_PX, WORKFLOW_PALETTE_WIDTH_PX } from "./palette-sidebar";

const VIEWPORT_W = 1200;
const VIEWPORT_H = 700;
const PALETTE_OCCLUSION_PX = WORKFLOW_PALETTE_WIDTH_PX + WORKFLOW_PALETTE_GUTTER_PX;

/**
 * jsdom lays nothing out, so report a fixed viewport (canvas-initial-camera
 * precedent) - but only for elements that are actually shown. jsdom applies no
 * CSS, so a `hidden` class would otherwise still measure full size and the
 * hidden-canvas cases here would prove nothing. Reporting 0 under a `hidden`
 * ancestor is what `display: none` really does, and it is the whole reason the
 * camera cannot be fitted until Canvas becomes visible.
 */
let widthSpy: PropertyDescriptor | undefined;
let heightSpy: PropertyDescriptor | undefined;
/** Current reported viewport width - mutable so a test can resize the window. */
let reportedWidth = VIEWPORT_W;

function isDisplayed(el: HTMLElement): boolean {
  for (let node: HTMLElement | null = el; node; node = node.parentElement) {
    if (node.classList.contains("hidden")) return false;
  }
  return true;
}

/**
 * The shared vitest setup stubs ResizeObserver to a no-op, which is right for
 * components that only need to not crash. The resize rescue IS the behaviour
 * under test here, so this file needs a stub it can actually fire.
 */
const observers = new Set<{ callback: ResizeObserverCallback; targets: Set<Element> }>();
let resizeObserverSpy: typeof globalThis.ResizeObserver | undefined;

class ControllableResizeObserver implements ResizeObserver {
  private entry = { callback: undefined as unknown as ResizeObserverCallback, targets: new Set<Element>() };
  constructor(callback: ResizeObserverCallback) {
    this.entry = { callback, targets: new Set() };
    observers.add(this.entry);
  }
  observe(target: Element) {
    this.entry.targets.add(target);
  }
  unobserve(target: Element) {
    this.entry.targets.delete(target);
  }
  disconnect() {
    observers.delete(this.entry);
  }
}

/** Resize the viewport and deliver the notifications a browser would. */
function resizeViewportTo(width: number) {
  reportedWidth = width;
  act(() => {
    for (const observer of [...observers]) {
      observer.callback([], {} as ResizeObserver);
    }
  });
}

beforeAll(() => {
  widthSpy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
  heightSpy = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return isDisplayed(this) ? reportedWidth : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return isDisplayed(this) ? VIEWPORT_H : 0;
    },
  });
  resizeObserverSpy = globalThis.ResizeObserver;
  globalThis.ResizeObserver = ControllableResizeObserver as unknown as typeof globalThis.ResizeObserver;
});

beforeEach(() => {
  reportedWidth = VIEWPORT_W;
  observers.clear();
});

afterAll(() => {
  if (widthSpy) Object.defineProperty(HTMLElement.prototype, "clientWidth", widthSpy);
  if (heightSpy) Object.defineProperty(HTMLElement.prototype, "clientHeight", heightSpy);
  if (resizeObserverSpy) globalThis.ResizeObserver = resizeObserverSpy;
});

/** A graph parked far from the world origin - the case a stale camera misses. */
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

const ALL_NODES = [...GRAPH.triggers, ...GRAPH.agents];

/** Captures the live store so a test can move the camera / graph as the app does. */
let liveStore: ReturnType<typeof useWorkflowCanvasReducer> | null = null;
const liveSetCamera = (camera: CanvasCamera) => liveStore?.setCamera(camera);

/**
 * Mirrors the editor route: the canvas stays MOUNTED and is hidden with CSS in
 * Run/Eval, with `interactionsDisabled` tracking the active mode. `canvasKey`
 * mirrors the route's own `key`, which remounts the canvas on a save or a
 * version switch while the store (and its camera) lives on outside.
 */
function Harness({
  inCanvasMode,
  autoCenterOnMount = false,
  canvasKey = "head",
}: {
  inCanvasMode: boolean;
  autoCenterOnMount?: boolean;
  canvasKey?: string;
}) {
  const store = useWorkflowCanvasReducer(GRAPH);
  const graphActions = useWorkflowGraphActions(store);
  liveStore = store;
  return (
    <div className={inCanvasMode ? undefined : "hidden"}>
      <WorkflowCanvas
        key={canvasKey}
        store={store}
        graphActions={graphActions}
        autoCenterOnMount={autoCenterOnMount}
        interactionsDisabled={!inCanvasMode}
      />
    </div>
  );
}

/** "Another version" of the workflow, parked far from where GRAPH sits. */
const FAR_TRIGGER: CanvasGraph["triggers"][number] = {
  id: "t1",
  x: 28_000,
  y: 27_000,
  definitions: [],
};
const FAR_AGENT: CanvasGraph["agents"][number] = { id: "a1", x: 28_300, y: 27_000 };
const FAR_AWAY_NODES = [FAR_TRIGGER, FAR_AGENT];

/**
 * What `store.reseed(graph, "keep")` does on a save / version switch: replace the
 * graph, keep the camera. The camera is only meaningful relative to the graph's
 * world coordinates, so this is precisely what strands it.
 */
function reseedFarAway() {
  act(() => {
    liveStore?.setTriggers([FAR_TRIGGER]);
    liveStore?.setAgents([FAR_AGENT]);
  });
}

function farNodesOnScreen(container: HTMLElement) {
  return visibleNodeCount(
    FAR_AWAY_NODES,
    readCamera(container),
    VIEWPORT_W,
    VIEWPORT_H,
    PALETTE_OCCLUSION_PX,
  );
}

/** Zoom deep onto the first node, as panning + wheel-zooming there would. */
function zoomOntoFirstNode(container: HTMLElement): string {
  const strip = visibleViewportStrip(VIEWPORT_W, PALETTE_OCCLUSION_PX);
  const camera = cameraCenteredOn(ALL_NODES[0], strip.width, VIEWPORT_H, 4, strip.offsetX);
  act(() => liveSetCamera?.(camera));
  return readCamera(container).transform;
}

function readCamera(container: HTMLElement) {
  const viewport = container.querySelector<HTMLElement>("[aria-label^='Workflow canvas']");
  const world = viewport?.firstElementChild as HTMLElement | null;
  const transform = world?.style.transform ?? "";
  const match = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\((-?[\d.]+)\)/.exec(transform);
  if (!match) throw new Error(`unparseable transform: ${transform}`);
  return {
    pan: { x: Number(match[1]), y: Number(match[2]) },
    zoom: Number(match[3]),
    transform,
  };
}

/** How many of the graph's nodes the on-screen camera shows, at a given width. */
function nodesOnScreenAt(container: HTMLElement, viewportW: number) {
  return visibleNodeCount(
    ALL_NODES,
    readCamera(container),
    viewportW,
    VIEWPORT_H,
    PALETTE_OCCLUSION_PX,
  );
}

function nodesOnScreen(container: HTMLElement) {
  return nodesOnScreenAt(container, reportedWidth);
}

/**
 * Let every already-scheduled animation frame run.
 *
 * Both refocus paths do their work inside a `requestAnimationFrame`, and jsdom
 * runs those off a timer that `waitFor` happily advances. Without draining them
 * first, a mount-time rescue can land in the middle of a later assertion and make
 * a test pass for the wrong reason - which is exactly what the first cut of the
 * resize tests below did.
 */
async function flushFrames(count = 3) {
  for (let i = 0; i < count; i += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

/** A camera at zoom 1 putting the graph's centre at `screenX`. */
function cameraShowingGraphAt(screenX: number): CanvasCamera {
  const centerX = (Math.min(...ALL_NODES.map((n) => n.x)) + Math.max(...ALL_NODES.map((n) => n.x))) / 2;
  const centerY = (Math.min(...ALL_NODES.map((n) => n.y)) + Math.max(...ALL_NODES.map((n) => n.y))) / 2;
  return { zoom: 1, pan: { x: screenX - centerX, y: VIEWPORT_H / 2 - centerY } };
}

describe("Canvas auto-refocus on becoming visible", () => {
  it("rescues a stale camera that frames empty space", async () => {
    // Mount hidden with the store's identity camera - which, for a graph parked
    // at ~20k world coords, shows nothing at all.
    const { container, rerender } = render(<Harness inCanvasMode={false} />);
    expect(nodesOnScreen(container)).toBe(0);

    rerender(<Harness inCanvasMode />);

    await waitFor(() => expect(nodesOnScreen(container)).toBe(ALL_NODES.length));
  });

  it("leaves a camera that already frames the graph exactly where it was", async () => {
    // The flow that must NOT be disturbed: the user positioned the view, dipped
    // into Run, and came back.
    const { container, rerender } = render(<Harness inCanvasMode autoCenterOnMount />);
    await waitFor(() => expect(nodesOnScreen(container)).toBe(ALL_NODES.length));
    const settled = readCamera(container).transform;

    rerender(<Harness inCanvasMode={false} />);
    rerender(<Harness inCanvasMode />);

    // Give the refocus frame a chance to fire, then assert nothing moved.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(readCamera(container).transform).toBe(settled);
  });

  it("leaves a deep zoom into one node alone across a mode round-trip", async () => {
    // Most of the graph is off-screen by design here. An area-based rescue rule
    // would read that as "lost" and snap back to fit, fighting the user's zoom.
    const { container, rerender } = render(<Harness inCanvasMode autoCenterOnMount />);
    await waitFor(() => expect(nodesOnScreen(container)).toBe(ALL_NODES.length));

    const zoomed = zoomOntoFirstNode(container);
    expect(nodesOnScreen(container)).toBeLessThan(ALL_NODES.length);
    expect(nodesOnScreen(container)).toBeGreaterThan(0);

    rerender(<Harness inCanvasMode={false} />);
    rerender(<Harness inCanvasMode />);

    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(readCamera(container).transform).toBe(zoomed);
  });

  it("rescues a version switch that strands the camera, without any mode change", async () => {
    // The save / version-switch path: the route remounts the canvas via its key
    // while the store keeps the camera, and the new version's nodes sit
    // somewhere else entirely. No mode flip is involved.
    const { container, rerender } = render(
      <Harness inCanvasMode autoCenterOnMount canvasKey="head" />,
    );
    await waitFor(() => expect(nodesOnScreen(container)).toBe(ALL_NODES.length));

    reseedFarAway();
    expect(farNodesOnScreen(container)).toBe(0);

    rerender(<Harness inCanvasMode autoCenterOnMount canvasKey="hist-v1" />);

    await waitFor(() => expect(farNodesOnScreen(container)).toBe(FAR_AWAY_NODES.length));
  });

  it("rescues the graph when the window shrinks under it, with no mode change", async () => {
    const { container } = render(<Harness inCanvasMode autoCenterOnMount />);
    await waitFor(() => expect(nodesOnScreen(container)).toBe(ALL_NODES.length));
    await flushFrames();

    // Park the graph toward the right of a wide viewport: perfectly visible at
    // 1200px, entirely outside the strip once the window is 400px.
    act(() => liveSetCamera(cameraShowingGraphAt(1000)));
    expect(nodesOnScreen(container)).toBe(ALL_NODES.length);
    const beforeResize = readCamera(container).transform;

    resizeViewportTo(400);

    await waitFor(() => expect(nodesOnScreenAt(container, 400)).toBe(ALL_NODES.length));
    // The resize is the only thing that could have moved it.
    expect(readCamera(container).transform).not.toBe(beforeResize);
  });

  it("leaves a resize alone while the graph is still on screen", async () => {
    const { container } = render(<Harness inCanvasMode autoCenterOnMount />);
    await waitFor(() => expect(nodesOnScreen(container)).toBe(ALL_NODES.length));
    await flushFrames();
    const settled = readCamera(container).transform;

    // A modest widening keeps everything visible, so the camera must not move.
    resizeViewportTo(1400);

    await flushFrames();
    expect(readCamera(container).transform).toBe(settled);
  });

  it("ignores a resize while Canvas is hidden, rescuing on the way back in", async () => {
    const { container, rerender } = render(<Harness inCanvasMode autoCenterOnMount />);
    await waitFor(() => expect(nodesOnScreen(container)).toBe(ALL_NODES.length));
    await flushFrames();
    act(() => liveSetCamera(cameraShowingGraphAt(1000)));
    const beforeHiding = readCamera(container).transform;

    rerender(<Harness inCanvasMode={false} autoCenterOnMount />);
    // Run mode's layout is narrower; measured while hidden this is 0 anyway, so
    // the rescue must defer rather than fit against a viewport nobody is seeing.
    resizeViewportTo(400);
    await flushFrames();
    expect(readCamera(container).transform).toBe(beforeHiding);

    rerender(<Harness inCanvasMode autoCenterOnMount />);

    await waitFor(() => expect(nodesOnScreenAt(container, 400)).toBe(ALL_NODES.length));
  });

  it("does not fit while still hidden - a hidden canvas has no size to fit into", async () => {
    // Regression guard: fitting against a zero-size viewport produces a garbage
    // camera that would then look "already seeded" and never be corrected.
    const { container } = render(<Harness inCanvasMode={false} autoCenterOnMount />);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(readCamera(container).transform).toBe("translate(0px, 0px) scale(1)");
  });
});
