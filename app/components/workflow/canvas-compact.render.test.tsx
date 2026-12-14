import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WorkflowCanvas } from "~/components/workflow/canvas";
import { COMPACT_LINKED_GAP, COMPACT_UNLINKED_GAP } from "~/components/workflow/canvas-compact";
import { useWorkflowCanvasReducer } from "~/components/workflow/canvas-state";
import { useWorkflowGraphActions } from "~/components/workflow/use-workflow-graph-actions";
import type { CanvasGraph } from "~/components/workflow/canvas-model";

/** Node boxes measure 0 under jsdom, so the canvas falls back to its default size. */
const NODE_W = 220;
const NODE_H = 100;
const ORIGIN = 20_000;

/**
 * `t1 -> wired` sits far too far apart; `loose` is wired to nothing and parked
 * right on top of the trigger. Compacting has to close the first gap and open
 * the second.
 */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: ORIGIN, y: ORIGIN, definitions: [] }],
  agents: [
    { id: "wired", x: ORIGIN + 1400, y: ORIGIN, libraryName: "Wired" },
    { id: "loose", x: ORIGIN, y: ORIGIN + 130, libraryName: "Loose" },
  ],
  humans: [],
  edges: [{ id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "wired" }],
};

function CanvasHarness({ graph }: { graph: CanvasGraph }) {
  const store = useWorkflowCanvasReducer(graph);
  const graphActions = useWorkflowGraphActions(store);
  return <WorkflowCanvas store={store} graphActions={graphActions} />;
}

function nodeAt(key: string): { x: number; y: number } {
  const el = document.querySelector(`[data-node-key="${key}"]`);
  if (!(el instanceof HTMLElement)) throw new Error(`no node ${key}`);
  return { x: Number.parseFloat(el.style.left), y: Number.parseFloat(el.style.top) };
}

/** Compaction lands within its 1px deadband of the target gap. */
function expectLinkedGap(value: number) {
  expect(value).toBeGreaterThanOrEqual(COMPACT_LINKED_GAP - 1);
  expect(value).toBeLessThanOrEqual(COMPACT_LINKED_GAP + 1);
}

function gapX(a: string, b: string): number {
  return Math.abs(nodeAt(a).x - nodeAt(b).x) - NODE_W;
}

/** Empty space between two node boxes, along whichever axis separates them. */
function clearance(a: string, b: string): number {
  return Math.max(gapX(a, b), Math.abs(nodeAt(a).y - nodeAt(b).y) - NODE_H);
}

function stubReducedMotion(reduce: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reduce && query === "(prefers-reduced-motion: reduce)",
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Compact spacing", () => {
  it("pulls wired nodes together and pushes unrelated ones apart", async () => {
    stubReducedMotion(true);
    const user = userEvent.setup();
    render(<CanvasHarness graph={GRAPH} />);

    expect(clearance("trigger:t1", "agent:wired")).toBeCloseTo(1400 - NODE_W, 0);
    expect(clearance("trigger:t1", "agent:loose")).toBeCloseTo(130 - NODE_H, 0);

    await user.click(screen.getByRole("button", { name: "Compact spacing" }));

    // The wire closes to the linked gap; the unrelated node is pushed well clear.
    expectLinkedGap(clearance("trigger:t1", "agent:wired"));
    expect(clearance("trigger:t1", "agent:loose")).toBeGreaterThanOrEqual(COMPACT_UNLINKED_GAP);
    expect(clearance("trigger:t1", "agent:wired")).toBeLessThan(
      clearance("trigger:t1", "agent:loose"),
    );
  });

  it("glides to the same result when motion is allowed, and undoes in one step", async () => {
    stubReducedMotion(false);
    const user = userEvent.setup();
    render(<CanvasHarness graph={GRAPH} />);

    await user.click(screen.getByRole("button", { name: "Compact spacing" }));

    await waitFor(() => expectLinkedGap(gapX("trigger:t1", "agent:wired")), { timeout: 3000 });

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(clearance("trigger:t1", "agent:wired")).toBeCloseTo(1400 - NODE_W, 0);
    expect(clearance("trigger:t1", "agent:loose")).toBeCloseTo(130 - NODE_H, 0);
  });

  it("finishes the glide when frames outrun React's commits", async () => {
    stubReducedMotion(false);
    // The glide steps aside when something else moves the graph, and it decides
    // that by comparing the live nodes against what it wrote. React commits
    // asynchronously, so on a loaded machine a frame can run while an earlier
    // write is still uncommitted. Driving every frame synchronously is that
    // race at its limit: no commit ever lands between frames, so a guard that
    // only accepts its newest write aborts on frame two and leaves the nodes
    // stranded part-way. Clock is stubbed so the 520ms tween takes six frames
    // rather than six frames' worth of real waiting.
    const user = userEvent.setup();
    let clock = 0;
    vi.stubGlobal("performance", { now: () => clock });
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      clock += 100;
      cb(clock);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", () => {});

    render(<CanvasHarness graph={GRAPH} />);
    await user.click(screen.getByRole("button", { name: "Compact spacing" }));

    expectLinkedGap(gapX("trigger:t1", "agent:wired"));
  });

  it("does nothing on a second press", async () => {
    stubReducedMotion(true);
    const user = userEvent.setup();
    render(<CanvasHarness graph={GRAPH} />);

    const button = screen.getByRole("button", { name: "Compact spacing" });
    await user.click(button);
    const settled = { t1: nodeAt("trigger:t1"), wired: nodeAt("agent:wired") };

    await user.click(button);

    expect(nodeAt("trigger:t1")).toEqual(settled.t1);
    expect(nodeAt("agent:wired")).toEqual(settled.wired);
    // No second history entry either — one press, one undo.
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(gapX("trigger:t1", "agent:wired")).toBeCloseTo(1400 - NODE_W, 0);
  });
});
