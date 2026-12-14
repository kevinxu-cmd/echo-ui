import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import { deriveOnboarding } from "./home-core";
import { HomeHeader, type HomeHeaderProps } from "./home-header";

function renderHeader(overrides: Partial<HomeHeaderProps> = {}) {
  const onboarding = deriveOnboarding({
    agentCount: 0,
    documentCount: 0,
    chatCount: 0,
    workflowCount: 0,
  });
  const props: HomeHeaderProps = {
    mode: "onboarding",
    steps: onboarding.steps,
    requiredDoneCount: onboarding.requiredDoneCount,
    requiredCount: onboarding.requiredCount,
    waitingAgentName: null,
    firstReadyAgentId: null,
    documentCount: 0,
    firstName: "Jordan",
    hour: 9,
    readyAgentCount: 3,
    workflowCount: 2,
    attentionCount: 0,
    ...overrides,
  };
  return { props, ...render(<MemoryRouter><HomeHeader {...props} /></MemoryRouter>) };
}

describe("HomeHeader", () => {
  it("cannot be hidden", () => {
    renderHeader();
    expect(screen.queryByRole("button", { name: "Hide" })).toBeNull();
  });
  it("numbers the two required steps, chat first, and offers the rest", () => {
    renderHeader();
    // Names, not text: each card's screenshot is decorative and hidden.
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(4);
    expect(links[0]).toHaveAccessibleName("Step 1, required: Start a chat. Ask an agent a question");
    expect(links[1]).toHaveAccessibleName("Step 2, required: Add a file. Upload to the Dataroom");
    expect(links[2]).toHaveAccessibleName("Optional: Create an agent. Agents are built per task");
    expect(links[3]).toHaveAccessibleName("Optional: Build a workflow. Automate a repeated task");
    expect(screen.getByText("0 of 2 required")).toBeInTheDocument();
  });
  it("anchors every setup card for the spotlight", () => {
    renderHeader();
    // The anchor is the whole card, which holds the overlay link.
    const card = screen.getByText("Start a chat").closest("[data-tour]");
    expect(card).toHaveAttribute("data-tour", "home-setup-run-task");
    expect(card?.querySelector("a")).toHaveAccessibleName(/^Step 1, required/);
  });
  it("numbers only the steps left to do, keeping their place", () => {
    const onboarding = deriveOnboarding({
      agentCount: 0,
      documentCount: 0,
      chatCount: 1,
      workflowCount: 0,
    });
    renderHeader({
      steps: onboarding.steps,
      requiredDoneCount: onboarding.requiredDoneCount,
    });
    // Done keeps its place in the rail but is no longer a way in.
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("aria-label"))).toEqual([
      "Step 2, required: Add a file. Upload to the Dataroom",
      "Optional: Create an agent. Agents are built per task",
      "Optional: Build a workflow. Automate a repeated task",
    ]);
    expect(screen.getByText("Start a chat").closest("[data-tour]")).toBeNull();
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 required")).toBeInTheDocument();
  });
  it("points each card at its create destination", () => {
    renderHeader({ mode: "build" });
    expect(screen.getByRole("link", { name: /^Add a file\./ })).toHaveAttribute(
      "href",
      "/dataroom",
    );
    expect(screen.getByRole("link", { name: "Create. A chatbot or agent" })).toHaveAttribute(
      "href",
      "/agent-library/new",
    );
    expect(screen.getByRole("link", { name: "Automate. A multi-step workflow" })).toHaveAttribute(
      "href",
      "/workflow/new",
    );
  });
  it("shows only the greeting in build mode when greetingOnly is set", () => {
    renderHeader({ mode: "build", greetingOnly: true, attentionCount: 2, onOpenAttention: () => {} });
    expect(screen.getByRole("heading", { level: 1, name: /^Good morning,\s+Jordan$/ })).toBeInTheDocument();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText(/agents? ready/)).toBeNull();
  });
  it("keeps the onboarding header whole when greetingOnly is set", () => {
    renderHeader({ greetingOnly: true });
    expect(screen.getAllByRole("link")).toHaveLength(4);
    expect(screen.getByText("Welcome to Echo")).toBeInTheDocument();
  });
});
