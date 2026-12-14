import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { Button } from "~/components/ui/atoms/button";
import { ChatAgentPicker } from "./chat-agent-picker";
import type { SelectorPersona } from "./agent-selector-logic";

const PERSONAS: SelectorPersona[] = [
  {
    id: "legal",
    name: "Legal",
    systemPrompt:
      "You are a senior legal professional reviewing contracts for liability, indemnification, and termination risk.",
    iconName: "Scale",
    color: "#0d9488",
    tags: ["law", "contracts"],
    usage: 4210,
    updatedAt: Date.parse("2026-07-02T00:00:00Z"),
    publishedByName: "Echo",
    ownedByUser: false,
    isDefault: true,
  },
  {
    id: "marketing",
    name: "Marketing",
    systemPrompt:
      "You are a senior marketing professional. You write positioning, campaign briefs, and channel plans for B2B software.",
    iconName: "Megaphone",
    color: "#db2777",
    tags: ["b2b", "content", "ads"],
    usage: 1200,
    updatedAt: Date.parse("2026-06-12T00:00:00Z"),
    publishedByName: "Echo",
    ownedByUser: false,
    isDefault: true,
  },
  {
    id: "sales",
    name: "Sales",
    systemPrompt: "You are a senior B2B sales representative preparing outreach and discovery-call summaries.",
    iconName: "TrendingUp",
    color: "#2563eb",
    tags: ["outbound"],
    usage: 2100,
    updatedAt: Date.parse("2026-07-20T00:00:00Z"),
    publishedByName: "you",
    ownedByUser: true,
    isDefault: false,
  },
  {
    id: "finance",
    name: "Finance",
    systemPrompt: "You are a financial analyst summarizing filings and building variance commentary.",
    iconName: "Landmark",
    color: "#d97706",
    tags: ["reports", "audit"],
    usage: 640,
    updatedAt: Date.parse("2026-05-30T00:00:00Z"),
    publishedByName: "Theo Marsh",
    ownedByUser: false,
    isDefault: false,
  },
  {
    id: "support",
    name: "Support Triage",
    systemPrompt: "You triage inbound support tickets and draft first responses.",
    iconName: null,
    color: null,
    tags: [],
    usage: 0,
    updatedAt: null,
    publishedByName: "you",
    ownedByUser: true,
    isDefault: false,
  },
];

const meta = {
  title: "Features/Chat/ChatAgentPicker",
  component: ChatAgentPicker,
  args: {
    open: true,
    onOpenChange: () => {},
    personas: PERSONAS,
    selectedAgentId: "legal",
    onSelect: () => {},
  },
} satisfies Meta<typeof ChatAgentPicker>;
export default meta;

type Story = StoryObj<typeof meta>;

function PickerDemo({ defaultOpen }: { defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [agentId, setAgentId] = useState("legal");
  const selected = PERSONAS.find((p) => p.id === agentId);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Agent: {selected?.name ?? "none"}
      </Button>
      <ChatAgentPicker
        open={open}
        onOpenChange={setOpen}
        personas={PERSONAS}
        selectedAgentId={agentId}
        onSelect={setAgentId}
      />
    </>
  );
}

/**
 * Click the Agent button to open the picker: search, sort, filter by
 * publisher, and switch between the card grid and the list. Picking an agent
 * selects it and closes the picker, and the button shows the new choice.
 */
export const Closed: Story = {
  name: "Default",
  parameters: { docs: { story: { height: 760 } } },
  render: function PickAnAgent() {
    const [open, setOpen] = useState(false);
    const [agentId, setAgentId] = useState("legal");
    const selected = PERSONAS.find((persona) => persona.id === agentId);
    return (
      <>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Agent: {selected?.name ?? "none"}
        </Button>
        <ChatAgentPicker
          open={open}
          onOpenChange={setOpen}
          personas={PERSONAS}
          selectedAgentId={agentId}
          onSelect={setAgentId}
        />
      </>
    );
  },
};

// Open on mount, for the Storybook canvas. The docs leave it out: a dialog that
// opens on mount pulls the reader's focus into its preview and scrolls the
// page. Default above is the same picker, opened from a button.
export const Open: Story = {
  tags: ["!docs"],
  render: () => <PickerDemo defaultOpen />,
};

/** A new organization with no agents yet: open the picker to see its empty state. */
export const NoAgents: Story = {
  name: "No agents yet",
  parameters: { docs: { story: { height: 760 } } },
  render: function NoAgentsYet() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button variant="outline" onClick={() => setOpen(true)}>
          Choose an agent
        </Button>
        <ChatAgentPicker
          open={open}
          onOpenChange={setOpen}
          personas={[]}
          selectedAgentId=""
          onSelect={() => setOpen(false)}
        />
      </>
    );
  },
};
