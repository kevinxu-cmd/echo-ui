import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { CanvasAgent } from "~/components/workflow/canvas-model";
import type { ToolAgent } from "~/lib/workflows.mappers";
import { collectWorkflowConnectors } from "./published-overview-logic";
import { PublishedIdentity } from "./published-identity";

function hubspot(): ToolAgent {
  return {
    id: "ta-hubspot",
    name: "HubSpot",
    slug: "hubspot",
    builtIn: true,
    iconName: null,
    description: "",
    systemPrompt: "",
    toolIds: ["hubspot.add_note"],
    providers: ["hubspot"],
    actions: [],
    connected: true,
  };
}

function identity(agents: CanvasAgent[], toolAgents: ToolAgent[]) {
  return render(
    <PublishedIdentity
      name="Competitor digest"
      iconName={null}
      connectors={collectWorkflowConnectors(agents, toolAgents)}
    />,
  );
}

describe("PublishedIdentity", () => {
  it("marks the write-capable connector and leaves web search read-only", () => {
    identity(
      [
        { id: "n1", x: 0, y: 0, agentId: "agent-writer", enabledToolIds: ["web_search"] },
        { id: "n2", x: 0, y: 0, agentId: "ta-hubspot", enabledToolIds: ["hubspot.add_note"] },
      ],
      [hubspot()],
    );
    expect(screen.getByRole("img", { name: "Web search" })).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "HubSpot · writes to an external system" }),
    ).toBeInTheDocument();
  });
});
