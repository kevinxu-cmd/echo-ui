// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { PublishedAgentPanels, type PublishedAgentPanelData } from "~/components/agent/published-agent-panels";

function agent(over: Partial<PublishedAgentPanelData> = {}): PublishedAgentPanelData {
  return {
    id: "agent-1",
    name: "Support",
    systemPrompt: "You help.",
    description: "",
    model: "model-under-test",
    tags: [],
    keywords: ["refund", "invoice"],
    visibility: "org_level",
    enabledTools: [],
    toolCatalog: [],
    toolConnections: [],
    isOrgAdmin: false,
    ...over,
  };
}

function renderPanels(data: PublishedAgentPanelData) {
  return render(
    <MemoryRouter>
      <PublishedAgentPanels agent={data} />
    </MemoryRouter>,
  );
}

describe("PublishedAgentPanels", () => {
  it("shows alignment anchors for a chat agent", () => {
    renderPanels(agent());
    expect(screen.getByText("Alignment anchors")).toBeInTheDocument();
  });

  it("leaves alignment anchors out for a tool agent", () => {
    renderPanels(agent({ tags: ["tool"], keywords: [] }));
    expect(screen.queryByText("Alignment anchors")).toBeNull();
    expect(screen.queryByText("No alignment anchors defined.")).toBeNull();
  });
});
