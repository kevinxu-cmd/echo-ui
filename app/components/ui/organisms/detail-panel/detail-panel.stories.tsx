import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { Bot } from "lucide-react";
import { useState } from "react";

import { Button } from "../../atoms/button";
import { DetailPanel } from "./detail-panel";
import { KeyValueList, PanelSection } from "./panel-section";

/** The positioned, clipping container the panel slides into, as a page gives it. */
const withPanelHost: Decorator = (Story) => (
  <div className="relative h-[560px] w-[720px] max-w-full overflow-hidden rounded-lg bg-[var(--bg-secondary)]">
    <Story />
  </div>
);

const meta = {
  title: "Organisms/DetailPanel",
  decorators: [withPanelHost],
  parameters: { router: { initialEntries: ["/workflows/1"] } },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

function DefaultDemo() {
  const [tab, setTab] = useState("Overview");
  return (
    <DetailPanel
      open
      onClose={() => {}}
      header={{
        kind: <Bot className="size-4" aria-hidden />,
        title: "Contract clause lookup",
        meta: "Legal Research · 22 rounds",
        nav: { onPrev: () => {}, onNext: () => {}, hasPrev: true, hasNext: true },
        openHref: "/workflows/1",
      }}
      tabs={{ items: ["Overview", "History"], active: tab, onChange: setTab }}
      footer={
        <>
          <Button variant="secondary" size="sm">
            Cancel
          </Button>
          <Button size="sm">Save</Button>
        </>
      }
    >
      <PanelSection label="Session">
        <KeyValueList
          rows={[
            { label: "Rounds", value: "22" },
            { label: "Status", value: "Active" },
          ]}
        />
      </PanelSection>
      <PanelSection label="Configuration">
        <KeyValueList
          rows={[
            { label: "Model", value: "claude-opus" },
            { label: "Temperature", value: "0.2" },
          ]}
        />
      </PanelSection>
    </DetailPanel>
  );
}

/** A panel with everything: a kind icon, a meta line, Previous and Next, a link to the full page, tabs, sections of values, and a footer of actions. */
export const Default: Story = {
  render: () => <DefaultDemo />,
};

/** Opened from another panel, it shows Back in place of the kind icon. */
export const Nested: Story = {
  render: () => (
    <DetailPanel
      open
      onClose={() => {}}
      header={{ onBack: () => {}, title: "Researcher", meta: "Agent" }}
    >
      <PanelSection label="Node">
        <KeyValueList rows={[{ label: "Kind", value: "Agent" }]} />
      </PanelSection>
    </DetailPanel>
  ),
};

/** On the first item of the list, Previous is unavailable. */
export const NavAtStart: Story = {
  render: () => (
    <DetailPanel
      open
      onClose={() => {}}
      header={{
        title: "Round 1 of 22",
        meta: "Stable",
        nav: { onPrev: () => {}, onNext: () => {}, hasPrev: false, hasNext: true },
      }}
    >
      <PanelSection label="Round">
        <KeyValueList rows={[{ label: "Score", value: "91" }]} />
      </PanelSection>
    </DetailPanel>
  ),
};
