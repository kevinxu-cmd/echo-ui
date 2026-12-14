/**
 * The canvas api's `addTrigger` — what the overview panel's "Add a trigger"
 * button drives. It must actually append a selected trigger node (the button
 * used to only un-collapse the palette, which is open by default: a no-op),
 * and it must respect the single-trigger invariant the palette enforces by
 * disabling its Trigger item.
 */

import { act, render } from "@testing-library/react";
import type { MutableRefObject } from "react";
import { describe, expect, it } from "vitest";

import { WorkflowCanvas, type WorkflowCanvasApi } from "~/components/workflow/canvas";
import type { CanvasGraph } from "~/components/workflow/canvas-model";
import { useWorkflowCanvasReducer } from "~/components/workflow/canvas-state";
import { useWorkflowGraphActions } from "~/components/workflow/use-workflow-graph-actions";

const EMPTY: CanvasGraph = { triggers: [], agents: [], humans: [], edges: [] };

function Harness({
  graph,
  apiRef,
  onGraphChange,
}: {
  graph: CanvasGraph;
  apiRef: MutableRefObject<WorkflowCanvasApi | null>;
  onGraphChange: (graph: CanvasGraph) => void;
}) {
  const store = useWorkflowCanvasReducer(graph);
  const graphActions = useWorkflowGraphActions(store);
  return (
    <WorkflowCanvas
      store={store}
      graphActions={graphActions}
      apiRef={apiRef}
      onGraphChange={onGraphChange}
    />
  );
}

describe("workflow canvas api addTrigger", () => {
  it("appends one trigger, and never a second", () => {
    const apiRef: MutableRefObject<WorkflowCanvasApi | null> = { current: null };
    const graphs: CanvasGraph[] = [];
    render(<Harness graph={EMPTY} apiRef={apiRef} onGraphChange={(g) => graphs.push(g)} />);

    act(() => apiRef.current?.addTrigger());
    expect(graphs.at(-1)?.triggers).toHaveLength(1);

    // A second call must not mint a second trigger.
    act(() => apiRef.current?.addTrigger());
    expect(graphs.at(-1)?.triggers).toHaveLength(1);
  });
});
