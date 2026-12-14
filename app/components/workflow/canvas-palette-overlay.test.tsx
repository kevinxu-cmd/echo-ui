import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { WorkflowCanvas } from "./canvas";
import type { CanvasGraph } from "./canvas-model";
import { useWorkflowCanvasReducer } from "./canvas-state";
import { useWorkflowGraphActions } from "./use-workflow-graph-actions";

const GRAPH: CanvasGraph = { triggers: [], agents: [], humans: [], edges: [] };

function Harness() {
  const store = useWorkflowCanvasReducer(GRAPH);
  const graphActions = useWorkflowGraphActions(store);
  return <WorkflowCanvas store={store} graphActions={graphActions} />;
}

describe("WorkflowCanvas palette overlay", () => {
  it("keeps the drawer mounted but out of the tab order when collapsed", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const palette = screen.getByRole("complementary", { name: "Workflow palette" });
    expect(palette).not.toHaveAttribute("inert");

    await user.click(screen.getByRole("button", { name: "Collapse palette" }));

    // Still in the DOM - collapsing slides it out rather than unmounting it.
    expect(screen.getByLabelText("Workflow palette", { selector: "aside" })).toBe(palette);
    await waitFor(() => expect(palette).toHaveAttribute("inert"));
    expect(palette).toHaveAttribute("aria-hidden", "true");
  });
});
