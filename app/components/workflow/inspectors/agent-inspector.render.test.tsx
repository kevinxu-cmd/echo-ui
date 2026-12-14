/**
 * The Input field's requirement has to be legible in the panel itself, not only
 * after "Check workflow" rejects the draft. These render the real inspector so
 * the badge, the error tone, and the assistive-tech wiring are proven together.
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Zap } from "lucide-react";
import { describe, expect, it, vi } from "vitest";

import { WorkflowAgentLinkedInspectorPanel } from "~/components/workflow/inspectors/agent-inspector";
import type { CanvasAgent, CanvasTrigger, WorkflowEdge } from "~/components/workflow/canvas-model";

const AGENT_ID = "a1";
const TRIGGERS: CanvasTrigger[] = [{ id: "t1", x: 0, y: 0, definitions: [] }];
const AGENTS: CanvasAgent[] = [
  { id: AGENT_ID, x: 240, y: 0, assigned: true, libraryName: "Summarizer" },
  { id: "up", x: 0, y: 0, assigned: true, libraryName: "Engineer" },
];

const TRIGGER_FED: WorkflowEdge[] = [
  { id: "e1", fromKind: "trigger", fromId: "t1", toKind: "agent", toId: AGENT_ID },
];
const AGENT_FED: WorkflowEdge[] = [
  ...TRIGGER_FED,
  { id: "e2", fromKind: "agent", fromId: "up", toKind: "agent", toId: AGENT_ID },
];

function renderPanel(overrides: { edges: WorkflowEdge[]; nodeInput?: string }) {
  return render(
    <WorkflowAgentLinkedInspectorPanel
      libraryName="Summarizer"
      libraryOptions={[]}
      integrationOptions={[]}
      toolAgent={null}
      nodeInput={overrides.nodeInput}
      onPatchOverrides={vi.fn()}
      agentId={AGENT_ID}
      edges={overrides.edges}
      triggers={TRIGGERS}
      agents={AGENTS}
      onPatchEmbeddedTriggerDefinition={vi.fn()}
      onRemoveEmbeddedTriggerDefinition={vi.fn()}
      onAssignFromLibrary={vi.fn()}
    />,
  );
}

const inputField = () => screen.getByRole("textbox", { name: "Input (user message)" });

describe("agent inspector Input requirement", () => {
  it("tells a trigger-fed agent's author the field is required", () => {
    renderPanel({ edges: TRIGGER_FED });
    const field = inputField();
    expect(field).toBeRequired();
    expect(field).toHaveAttribute("aria-invalid", "true");
  });

  it("does not nag an agent that inherits upstream output", () => {
    renderPanel({ edges: AGENT_FED });
    const field = inputField();
    expect(field).not.toBeRequired();
    expect(field).not.toHaveAttribute("aria-invalid");
  });

  it("edits Input and Output format in field cards with expand and copy", () => {
    renderPanel({ edges: TRIGGER_FED });
    expect(inputField()).toHaveAttribute("aria-describedby", screen.getByText(/needs an Input to run/).id);
    expect(screen.getByRole("button", { name: "Expand Input (user message)" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy Input (user message)" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Output format" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand Output format" })).toBeInTheDocument();
  });
});

describe("agent inspector tool switches", () => {
  const TOOL_AGENT = {
    id: "ta1",
    name: "Inbox Assistant",
    slug: "inbox-assistant",
    builtIn: true,
    iconName: null,
    description: "",
    systemPrompt: "",
    toolIds: ["gmail.send_email", "gmail.search", "slack.post_message"],
    providers: ["google", "slack"],
    actions: [
      { id: "gmail.send_email", name: "Send email", description: "", connectionKey: "google" },
      { id: "gmail.search", name: "Search mail", description: "", connectionKey: "google" },
      { id: "slack.post_message", name: "Post message", description: "", connectionKey: "slack" },
    ],
    connected: false,
  };

  function renderTools() {
    const onPatchOverrides = vi.fn();
    render(
      <WorkflowAgentLinkedInspectorPanel
        libraryName="Inbox Assistant"
        libraryOptions={[]}
        integrationOptions={[]}
        toolAgent={TOOL_AGENT}
        enabledToolIds={["gmail.send_email"]}
        connectedProviders={new Set(["google"])}
        onPatchOverrides={onPatchOverrides}
        agentId={AGENT_ID}
        edges={TRIGGER_FED}
        triggers={TRIGGERS}
        agents={AGENTS}
        onPatchEmbeddedTriggerDefinition={vi.fn()}
        onRemoveEmbeddedTriggerDefinition={vi.fn()}
        onAssignFromLibrary={vi.fn()}
      />,
    );
    return onPatchOverrides;
  }

  it("names each switch after its tool and reports whether it is on", () => {
    renderTools();
    expect(screen.getByRole("switch", { name: "Send email" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "Search mail" })).not.toBeChecked();
  });

  it("turns a tool on for this node", () => {
    const onPatchOverrides = renderTools();
    fireEvent.click(screen.getByRole("switch", { name: "Search mail" }));
    expect(onPatchOverrides).toHaveBeenCalledWith({ enabledToolIds: ["gmail.send_email", "gmail.search"] });
  });

  it("cannot turn on a tool whose provider is not connected", () => {
    const onPatchOverrides = renderTools();
    const blocked = screen.getByRole("switch", { name: "Post message" });
    expect(blocked).toBeDisabled();
    fireEvent.click(blocked);
    expect(onPatchOverrides).not.toHaveBeenCalled();
  });
});

describe("agent inspector agent card", () => {
  const OPTIONS = ["Summarizer", "Engineer", "Researcher"].map((label) => ({
    id: label.toLowerCase(),
    label,
    description: `${label} agent`,
    detail: "",
    Icon: Zap,
  }));

  function renderCard() {
    const onAssignFromLibrary = vi.fn();
    render(
      <WorkflowAgentLinkedInspectorPanel
        libraryName="Summarizer"
        libraryOptions={OPTIONS}
        integrationOptions={[]}
        toolAgent={null}
        onPatchOverrides={vi.fn()}
        agentId={AGENT_ID}
        edges={TRIGGER_FED}
        triggers={TRIGGERS}
        agents={[{ ...AGENTS[0], agentId: "lib-42" }, AGENTS[1]]}
        onPatchEmbeddedTriggerDefinition={vi.fn()}
        onRemoveEmbeddedTriggerDefinition={vi.fn()}
        onAssignFromLibrary={onAssignFromLibrary}
      />,
    );
    return onAssignFromLibrary;
  }

  const swapButton = () => screen.getByRole("button", { name: /Choose another agent/ });

  it("opens and edits the agent from inside the card, in a new tab", () => {
    renderCard();
    const open = screen.getByRole("link", { name: "Open Summarizer in a new tab" });
    const edit = screen.getByRole("link", { name: "Edit Summarizer in a new tab" });
    expect(open).toHaveAttribute("href", "/agent-library/lib-42");
    expect(edit).toHaveAttribute("href", "/agent-library/lib-42?edit=1");
    expect(open).toHaveAttribute("target", "_blank");
    expect(open.closest(".group\\/agent-card")).toContainElement(edit);
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("hovering the swap icon opens the agent list and a pick swaps the agent", async () => {
    const onAssign = renderCard();
    fireEvent.pointerEnter(swapButton());
    const list = await screen.findByRole("listbox", { name: "Library agents" });
    expect(swapButton()).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(within(list).getByRole("option", { name: /Engineer/ }));
    expect(onAssign).toHaveBeenCalledWith(expect.objectContaining({ label: "Engineer" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
  });

  it("a click on the swap icon opens the list for keyboard users", async () => {
    renderCard();
    fireEvent.click(swapButton());
    expect(await screen.findByRole("listbox", { name: "Library agents" })).toBeInTheDocument();
  });
});
