import { describe, expect, it } from "vitest";

import {
  cameraCenteredOn,
  clientPointToWorld,
  fitView,
  shouldRefitGraph,
  viewportCenterWorld,
  visibleNodeCount,
  visibleViewportStrip,
  visibleViewportWidth,
  wheelZoomFactor,
  type CanvasCamera,
} from "~/components/workflow/canvas-coords";

const IDENTITY: CanvasCamera = { pan: { x: 0, y: 0 }, zoom: 1 };

describe("clientPointToWorld", () => {
  it("divides by zoom after removing pan (pan + zoom combined)", () => {
    const camera: CanvasCamera = { pan: { x: 50, y: -30 }, zoom: 2 };
    // viewport point (250, 170) -> ((250 - 50) / 2, (170 + 30) / 2)
    expect(clientPointToWorld(260, 180, { left: 10, top: 10 }, camera)).toEqual({ x: 100, y: 100 });
  });

  it("round-trips: world -> screen (forward transform) -> world", () => {
    const camera: CanvasCamera = { pan: { x: -123.5, y: 987.25 }, zoom: 0.37 };
    const origin = { left: 264, top: 57 };
    const world = { x: 20_480.75, y: 19_312.5 };
    const clientX = world.x * camera.zoom + camera.pan.x + origin.left;
    const clientY = world.y * camera.zoom + camera.pan.y + origin.top;
    const back = clientPointToWorld(clientX, clientY, origin, camera);
    expect(back.x).toBeCloseTo(world.x, 6);
    expect(back.y).toBeCloseTo(world.y, 6);
  });
});

describe("viewportCenterWorld", () => {
  it("maps the viewport center through the inverse camera transform", () => {
    const camera: CanvasCamera = { pan: { x: 100, y: 40 }, zoom: 0.5 };
    expect(viewportCenterWorld(800, 600, camera)).toEqual({ x: 600, y: 520 });
  });
});

describe("cameraCenteredOn", () => {
  it("accounts for zoom", () => {
    const cam = cameraCenteredOn({ x: 100, y: 50 }, 800, 600, 2);
    expect(cam).toEqual({ zoom: 2, pan: { x: 200, y: 200 } });
  });

  it("round-trips with viewportCenterWorld", () => {
    const cam = cameraCenteredOn({ x: -40, y: 900 }, 1024, 768, 0.5);
    expect(viewportCenterWorld(1024, 768, cam)).toEqual({ x: -40, y: 900 });
  });
});

describe("fitView", () => {
  it("centers an empty graph at zoom 1", () => {
    const cam = fitView([], 800, 600);
    expect(cam.zoom).toBe(1);
    expect(cam.pan.x).toBe((800 - 40_000) / 2);
    expect(cam.pan.y).toBe((600 - 40_000) / 2);
  });

  it("fits a single node into the viewport", () => {
    const cam = fitView([{ x: 20_000, y: 20_000 }], 800, 600);
    expect(cam.zoom).toBeGreaterThan(0);
    const cx = (800 / 2 - cam.pan.x) / cam.zoom;
    const cy = (600 / 2 - cam.pan.y) / cam.zoom;
    expect(cx).toBeCloseTo(20_000, 0);
    expect(cy).toBeCloseTo(20_000, 0);
  });

  it("zooms out for spread nodes", () => {
    const cam = fitView(
      [
        { x: 0, y: 0 },
        { x: 4000, y: 3000 },
      ],
      800,
      600,
      { padding: 80 },
    );
    expect(cam.zoom).toBeLessThan(1);
  });
});

describe("visibleViewportWidth", () => {
  it("subtracts the overlay's width", () => {
    expect(visibleViewportWidth(1200, 350)).toBe(850);
  });

  it("ignores a negative occlusion", () => {
    expect(visibleViewportWidth(1200, -50)).toBe(1200);
  });

  it("never yields less than half the viewport", () => {
    // A window narrow enough for the drawer to swallow most of the canvas:
    // biasing everything into a sliver reads worse than tolerating overlap.
    expect(visibleViewportWidth(400, 350)).toBe(200);
    expect(visibleViewportWidth(400, 10_000)).toBe(200);
  });

  it("passes through an unmeasured viewport untouched", () => {
    expect(visibleViewportWidth(0, 350)).toBe(0);
  });
});

describe("visibleViewportStrip", () => {
  it("starts the strip after a left drawer", () => {
    expect(visibleViewportStrip(1200, 236)).toEqual({ offsetX: 236, width: 964 });
  });

  it("subtracts both drawers at once", () => {
    expect(visibleViewportStrip(1200, 236, 350)).toEqual({ offsetX: 236, width: 614 });
  });

  it("ignores negative occlusions", () => {
    expect(visibleViewportStrip(1200, -20, -50)).toEqual({ offsetX: 0, width: 1200 });
  });

  it("keeps half the viewport visible, shrinking both sides in proportion", () => {
    // 300 + 100 asked for on a 400px viewport: only 200 is available, so each
    // side keeps its share of the bias instead of one drawer starving the other.
    expect(visibleViewportStrip(400, 300, 100)).toEqual({ offsetX: 150, width: 200 });
  });

  it("passes through an unmeasured viewport untouched", () => {
    expect(visibleViewportStrip(0, 236, 350)).toEqual({ offsetX: 0, width: 0 });
  });
});

describe("camera helpers under an overlay drawer", () => {
  it("centers a focused node between BOTH drawers", () => {
    const target = { x: 20_000, y: 20_000 };
    const strip = visibleViewportStrip(1200, 236, 350);
    const cam = cameraCenteredOn(target, strip.width, 600, 1, strip.offsetX);
    const screenX = target.x * cam.zoom + cam.pan.x;
    // Clear of the palette on the left and the editor drawer on the right.
    expect(screenX).toBeGreaterThan(236);
    expect(screenX).toBeLessThan(1200 - 350);
    expect(screenX).toBe(236 + (1200 - 236 - 350) / 2);
  });

  it("fits the graph between BOTH drawers", () => {
    const nodes = [
      { x: 0, y: 0 },
      { x: 4000, y: 3000 },
    ];
    const strip = visibleViewportStrip(1200, 236, 350);
    const cam = fitView(nodes, strip.width, 600, { offsetX: strip.offsetX });
    const centerX = ((0 + 4000) / 2) * cam.zoom + cam.pan.x;
    expect(centerX).toBeCloseTo(236 + (1200 - 236 - 350) / 2, 0);
  });

  it("keeps an empty graph's world center in the visible strip", () => {
    const strip = visibleViewportStrip(1200, 236);
    const cam = fitView([], strip.width, 600, { offsetX: strip.offsetX });
    const screenX = 20_000 * cam.zoom + cam.pan.x;
    expect(screenX).toBeCloseTo(236 + (1200 - 236) / 2, 6);
  });

  it("reads the strip center back through viewportCenterWorld", () => {
    const strip = visibleViewportStrip(1200, 236);
    const cam = cameraCenteredOn({ x: 900, y: 400 }, strip.width, 600, 0.5, strip.offsetX);
    expect(viewportCenterWorld(strip.width, 600, cam, strip.offsetX)).toEqual({ x: 900, y: 400 });
  });
});

describe("wheelZoomFactor", () => {
  it("zooms in on a negative delta and out on a positive one", () => {
    expect(wheelZoomFactor(-10, false)).toBeGreaterThan(1);
    expect(wheelZoomFactor(10, false)).toBeLessThan(1);
  });

  /**
   * The regression this file guards: the read-only graph view used to apply a
   * flat `deltaY < 0 ? 1.1 : 1/1.1` per event. A Mac trackpad fires a stream of
   * tiny deltas, so one light swipe compounded dozens of 10% jumps. Scaling by
   * the delta keeps a single small event well under a discrete button step.
   */
  it("keeps one small trackpad event far below a 10% button step", () => {
    expect(wheelZoomFactor(-4, false)).toBeLessThan(1.1);
    expect(wheelZoomFactor(-4, false)).toBeCloseTo(1.008, 3);
  });

  it("is continuous: many small events equal one big event of the same distance", () => {
    const oneBig = wheelZoomFactor(-120, false);
    let stepped = 1;
    for (let i = 0; i < 30; i += 1) stepped *= wheelZoomFactor(-4, false);
    expect(stepped).toBeCloseTo(oneBig, 10);
  });

  it("is reversible: swiping back the same distance restores the starting zoom", () => {
    expect(wheelZoomFactor(-40, false) * wheelZoomFactor(40, false)).toBeCloseTo(1, 10);
  });

  it("reacts harder to pinch, which reports smaller deltas for the same intent", () => {
    expect(wheelZoomFactor(-10, true)).toBeGreaterThan(wheelZoomFactor(-10, false));
  });
});

/**
 * The rescue rule behind Canvas mode's auto-refocus: returning to Canvas keeps
 * the camera you left, unless that camera no longer shows the graph at all.
 */
const RESCUE_NODES = [
  { x: 20_400, y: 20_050 },
  { x: 20_700, y: 20_050 },
  { x: 21_000, y: 20_400 },
];
const RESCUE_W = 1200;
const RESCUE_H = 700;

describe("visibleNodeCount", () => {
  it("counts every node of a fitted graph", () => {
    const camera = fitView(RESCUE_NODES, RESCUE_W, RESCUE_H);
    expect(visibleNodeCount(RESCUE_NODES, camera, RESCUE_W, RESCUE_H)).toBe(3);
  });

  it("counts nothing when the camera points at empty world space", () => {
    // A camera left over from another version's layout, or from a viewport that
    // has since resized: the graph sits far outside the viewport.
    expect(visibleNodeCount(RESCUE_NODES, IDENTITY, RESCUE_W, RESCUE_H)).toBe(0);
  });

  it("still counts a node only half on screen - partly visible is visible", () => {
    const fitted = fitView(RESCUE_NODES, RESCUE_W, RESCUE_H);
    // Slide the graph left until only its rightmost node clips the left edge.
    const camera: CanvasCamera = { ...fitted, pan: { x: fitted.pan.x - 1000, y: fitted.pan.y } };
    const count = visibleNodeCount(RESCUE_NODES, camera, RESCUE_W, RESCUE_H);
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(3);
  });

  it("does not count nodes hidden behind a drawer", () => {
    const fitted = fitView(RESCUE_NODES, RESCUE_W, RESCUE_H);
    const full = visibleNodeCount(RESCUE_NODES, fitted, RESCUE_W, RESCUE_H);
    // A drawer covering all but a sliver of the right edge hides the graph even
    // though the raw viewport still "contains" it.
    const behind = visibleNodeCount(RESCUE_NODES, fitted, RESCUE_W, RESCUE_H, 1190);
    expect(full).toBe(3);
    expect(behind).toBeLessThan(full);
  });

  it("counts nothing for an unmeasured viewport", () => {
    expect(visibleNodeCount(RESCUE_NODES, IDENTITY, 0, 0)).toBe(0);
  });
});

describe("shouldRefitGraph", () => {
  it("leaves a camera that still frames the graph alone", () => {
    // The whole point of the rescue rule: panning to a node, dipping into Run
    // and coming back must NOT yank the view.
    expect(shouldRefitGraph(RESCUE_NODES, fitView(RESCUE_NODES, RESCUE_W, RESCUE_H), RESCUE_W, RESCUE_H)).toBe(false);
  });

  it("asks for a refit when the graph is entirely off-screen", () => {
    expect(shouldRefitGraph(RESCUE_NODES, IDENTITY, RESCUE_W, RESCUE_H)).toBe(true);
  });

  it("leaves a deep zoom into ONE node alone", () => {
    // The regression an area-based rule would cause: zoomed in on a single node
    // of a large graph, most of the graph is off-screen by design. Snapping back
    // to fit here would fight the user's own zoom.
    const target = RESCUE_NODES[0];
    const zoomed = cameraCenteredOn(target, RESCUE_W, RESCUE_H, 4);
    expect(visibleNodeCount(RESCUE_NODES, zoomed, RESCUE_W, RESCUE_H)).toBe(1);
    expect(shouldRefitGraph(RESCUE_NODES, zoomed, RESCUE_W, RESCUE_H)).toBe(false);
  });

  it("never refits an unmeasured viewport - there is no camera to compute yet", () => {
    expect(shouldRefitGraph(RESCUE_NODES, IDENTITY, 0, 0)).toBe(false);
  });

  it("never refits an empty graph", () => {
    expect(shouldRefitGraph([], IDENTITY, RESCUE_W, RESCUE_H)).toBe(false);
  });
});
