import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { CanvasGraph } from "~/components/workflow/canvas-model";
import { PublishedGraph } from "./published-graph";

/** trigger -> seed -> (news | fin) */
const GRAPH: CanvasGraph = {
  triggers: [{ id: "t1", x: 0, y: 0, definitions: [] }],
  agents: [
    { id: "seed", x: 240, y: 0, libraryName: "Seed" },
    { id: "news", x: 480, y: -80, libraryName: "News" },
    { id: "fin", x: 480, y: 80, libraryName: "Financials" },
  ],
  humans: [],
  edges: [
    { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: "seed" },
    { id: "e2", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "news" },
    { id: "e3", fromKind: "agent", fromId: "seed", toKind: "agent", toId: "fin" },
  ],
};

describe("PublishedGraph spine collapse", () => {
  it("collapses from the panel and reopens from the graph toolbar", async () => {
    const user = userEvent.setup();
    render(<PublishedGraph graph={GRAPH} toolCount={3} />);

    expect(screen.getByRole("tree", { name: "Workflow stages" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Expand spine" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Collapse spine" }));

    expect(screen.queryByRole("tree", { name: "Workflow stages" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Collapse spine" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand spine" }));

    expect(screen.getByRole("tree", { name: "Workflow stages" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Expand spine" })).not.toBeInTheDocument();
  });

});
