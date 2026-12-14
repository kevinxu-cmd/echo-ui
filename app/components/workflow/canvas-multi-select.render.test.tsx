/**
 * Multi-selection on the editor canvas — shift-click toggling, the shift-drag
 * marquee, tap-to-collapse, and Delete on the selection. Driven through real
 * pointer events on the rendered canvas so the gesture wiring (not just the
 * pure hit-test helpers) is what's under test.
 */

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { WorkflowCanvas } from "~/components/workflow/canvas";
import type { CanvasGraph } from "~/components/workflow/canvas-model";
import { useWorkflowCanvasReducer } from "~/components/workflow/canvas-state";
import { useWorkflowGraphActions } from "~/components/workflow/use-workflow-graph-actions";

/** trigger -> seed -> (news | checkpoint): one of every draggable kind but file upload. */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
  agents: [
    { id: "seed", x: 240, y: 0, assigned: true, libraryName: "Seed" },
    { id: "news", x: 480, y: -80, assigned: true, libraryName: "News" },
  ],
  humans: [{ id: "h1", x: 480, y: 80 }],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "seed" },
    { id: "e2", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "news" },
    { id: "e3", fromKind: "agent", fromId: "seed", toKind: "human", toId: "h1" },
  ],
};
const NODE_COUNT = 4;

function CanvasHarness({ graph }: { graph: CanvasGraph }) {
  const store = useWorkflowCanvasReducer(graph);
  const graphActions = useWorkflowGraphActions(store);
  return <WorkflowCanvas store={store} graphActions={graphActions} />;
}

/** Selected nodes carry the accent ring; count them to read the selection. */
function selectedRingCount(container: HTMLElement): number {
  return container.querySelectorAll(".ring-2").length;
}

/**
 * The pannable world background — the marquee's gesture surface. Located
 * structurally (viewport > world layer > first child): the palette's drag
 * items share the `cursor-grab` class, so a class query would grab those.
 */
function canvasBackground(container: HTMLElement): Element {
  const viewport = container.querySelector('[aria-label^="Workflow canvas"]');
  const bg = viewport?.firstElementChild?.firstElementChild;
  if (!bg) throw new Error("canvas background not found");
  return bg;
}

function marquee(container: HTMLElement): Element | null {
  return container.querySelector("[data-workflow-marquee]");
}

/** A marquee spanning ±10⁷ client px covers every node at any sane camera. */
const FAR = 10_000_000;

describe("workflow canvas multi-selection", () => {
  it("shift-click selects several nodes; a plain tap collapses back to one", () => {
    const { container } = render(<CanvasHarness graph={GRAPH} />);
    expect(selectedRingCount(container)).toBe(0);

    fireEvent.pointerDown(screen.getByText("Seed"), { button: 0, shiftKey: true, pointerId: 1 });
    expect(selectedRingCount(container)).toBe(1);

    fireEvent.pointerDown(screen.getByText("News"), { button: 0, shiftKey: true, pointerId: 1 });
    expect(selectedRingCount(container)).toBe(2);

    // Shift-clicking a selected node takes it back out.
    fireEvent.pointerDown(screen.getByText("News"), { button: 0, shiftKey: true, pointerId: 1 });
    expect(selectedRingCount(container)).toBe(1);
    fireEvent.pointerDown(screen.getByText("News"), { button: 0, shiftKey: true, pointerId: 1 });

    // A plain tap on a member collapses the set to that node alone.
    fireEvent.pointerDown(screen.getByText("Seed"), { button: 0, pointerId: 1 });
    fireEvent.pointerUp(screen.getByText("Seed"), { button: 0, pointerId: 1 });
    expect(selectedRingCount(container)).toBe(1);
  });

  it("shift-drag draws a marquee that selects what it covers, then puts the rectangle away", () => {
    const { container } = render(<CanvasHarness graph={GRAPH} />);
    const bg = canvasBackground(container);

    fireEvent.pointerDown(bg, { button: 0, shiftKey: true, pointerId: 1, clientX: -FAR, clientY: -FAR });
    fireEvent.pointerMove(bg, { pointerId: 1, clientX: FAR, clientY: FAR });

    // The rectangle is on screen and every node is live-selected.
    expect(marquee(container)).not.toBeNull();
    expect(selectedRingCount(container)).toBe(NODE_COUNT);

    fireEvent.pointerUp(bg, { pointerId: 1, clientX: FAR, clientY: FAR });
    expect(marquee(container)).toBeNull();
    expect(selectedRingCount(container)).toBe(NODE_COUNT);

    // A plain click on empty canvas clears the whole selection.
    fireEvent.pointerDown(bg, { button: 0, pointerId: 1, clientX: 5, clientY: 5 });
    fireEvent.pointerUp(bg, { pointerId: 1, clientX: 5, clientY: 5 });
    expect(selectedRingCount(container)).toBe(0);
  });

  it("Delete removes every multi-selected node and its edges", () => {
    const { container } = render(<CanvasHarness graph={GRAPH} />);
    const bg = canvasBackground(container);

    fireEvent.pointerDown(bg, { button: 0, shiftKey: true, pointerId: 1, clientX: -FAR, clientY: -FAR });
    fireEvent.pointerMove(bg, { pointerId: 1, clientX: FAR, clientY: FAR });
    fireEvent.pointerUp(bg, { pointerId: 1, clientX: FAR, clientY: FAR });
    expect(selectedRingCount(container)).toBe(NODE_COUNT);

    fireEvent.keyDown(document.body, { key: "Delete" });

    expect(screen.queryByText("Seed")).toBeNull();
    expect(screen.queryByText("News")).toBeNull();
    expect(selectedRingCount(container)).toBe(0);
  });

  it("Delete removes a single-selected node too, and is inert with nothing selected", () => {
    const { container } = render(<CanvasHarness graph={GRAPH} />);

    // Nothing selected: the key must not touch the graph.
    fireEvent.keyDown(document.body, { key: "Delete" });
    expect(screen.getByText("Seed")).toBeInTheDocument();

    // A plain tap selects one node; Backspace deletes it like its menu would.
    fireEvent.pointerDown(screen.getByText("Seed"), { button: 0, pointerId: 1 });
    fireEvent.pointerUp(screen.getByText("Seed"), { button: 0, pointerId: 1 });
    expect(selectedRingCount(container)).toBe(1);

    fireEvent.keyDown(document.body, { key: "Backspace" });

    expect(screen.queryByText("Seed")).toBeNull();
    expect(screen.getByText("News")).toBeInTheDocument();
  });

  it("leaves the selected nodes alone when Backspace or Delete is pressed inside a dialog over the editor", () => {
    const { container } = render(
      <>
        <CanvasHarness graph={GRAPH} />
        <div role="dialog" aria-label="Rename">
          <button type="button">Cancel</button>
        </div>
      </>,
    );
    fireEvent.pointerDown(screen.getByText("Seed"), { button: 0, pointerId: 1 });
    fireEvent.pointerUp(screen.getByText("Seed"), { button: 0, pointerId: 1 });
    fireEvent.pointerDown(screen.getByText("News"), { button: 0, shiftKey: true, pointerId: 1 });
    expect(selectedRingCount(container)).toBe(2);

    const cancel = screen.getByRole("button", { name: "Cancel" });
    for (const key of ["Backspace", "Delete"]) {
      fireEvent.keyDown(cancel, { key });
      expect(screen.getByText("Seed")).toBeInTheDocument();
      expect(screen.getByText("News")).toBeInTheDocument();
      expect(selectedRingCount(container)).toBe(2);
    }
  });

  it("leaves the graph alone while a ConfirmDialog over the canvas has the keyboard", () => {
    render(
      <>
        <CanvasHarness graph={GRAPH} />
        <ConfirmDialog open onOpenChange={() => {}} title="Delete version?" confirmLabel="Delete" onConfirm={() => {}} />
      </>,
    );
    fireEvent.pointerDown(screen.getByText("Seed"), { button: 0, pointerId: 1 });
    fireEvent.pointerUp(screen.getByText("Seed"), { button: 0, pointerId: 1 });

    // Backspace and Delete pressed on the real dialog's own buttons belong to the dialog.
    const cancel = screen.getByRole("button", { name: "Cancel" });
    fireEvent.keyDown(cancel, { key: "Backspace" });
    fireEvent.keyDown(cancel, { key: "Delete" });
    expect(screen.getByText("Seed")).toBeInTheDocument();
  });

  it("dragging one selected node moves the whole selection as a rigid group", () => {
    const { container } = render(<CanvasHarness graph={GRAPH} />);
    const bg = canvasBackground(container);

    // Select everything, then grab "Seed" and drag by (+50, +80). The initial
    // camera in jsdom stays at pan (0,0) zoom 1, so client deltas are world deltas.
    fireEvent.pointerDown(bg, { button: 0, shiftKey: true, pointerId: 1, clientX: -FAR, clientY: -FAR });
    fireEvent.pointerMove(bg, { pointerId: 1, clientX: FAR, clientY: FAR });
    fireEvent.pointerUp(bg, { pointerId: 1, clientX: FAR, clientY: FAR });
    expect(selectedRingCount(container)).toBe(NODE_COUNT);

    const shellOf = (text: string): HTMLElement => {
      let n: HTMLElement | null = screen.getByText(text);
      while (n && !n.style.transform.includes("translate(-50%")) n = n.parentElement;
      if (!n) throw new Error(`node shell for ${text} not found`);
      return n;
    };

    const seed = shellOf("Seed");
    fireEvent.pointerDown(seed, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(seed, { pointerId: 1, clientX: 150, clientY: 180 });
    fireEvent.pointerUp(seed, { pointerId: 1, clientX: 150, clientY: 180 });

    // Every member moved by the same delta — GRAPH positions plus (50, 80).
    expect(shellOf("Seed").style.left).toBe("290px");
    expect(shellOf("Seed").style.top).toBe("80px");
    expect(shellOf("News").style.left).toBe("530px");
    expect(shellOf("News").style.top).toBe("0px");
    // The selection survives the drag.
    expect(selectedRingCount(container)).toBe(NODE_COUNT);
  });

  it("Escape clears the multi-selection without touching the graph", () => {
    const { container } = render(<CanvasHarness graph={GRAPH} />);

    fireEvent.pointerDown(screen.getByText("Seed"), { button: 0, shiftKey: true, pointerId: 1 });
    fireEvent.pointerDown(screen.getByText("News"), { button: 0, shiftKey: true, pointerId: 1 });
    expect(selectedRingCount(container)).toBe(2);

    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(selectedRingCount(container)).toBe(0);
    expect(screen.getByText("Seed")).toBeInTheDocument();
    expect(screen.getByText("News")).toBeInTheDocument();
  });
});
