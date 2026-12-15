import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { AgentGlyph } from "~/components/chat/agent-glyph";
import { PromptView } from "~/components/prompt/prompt-view";
import { AgentBuilderShell, type AgentPageState } from "./agent-builder-shell";
import type { StepDef, StepId } from "./agent-step-nav";
import { AgentVersionRail } from "./agent-version-rail";
import { STORY_DRAFTS, STORY_VERSIONS } from "./agent-version-story-fixtures";

const PROMPT = `# Role
You review commercial contracts for the legal team.

## How to answer
- Quote the clause you rely on, with its section number.
- Flag anything outside our standard terms.
- Say when a question needs a lawyer.`;

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 p-4">
      <h2 className="text-small font-medium text-[var(--text-secondary)]">{title}</h2>
      <div className="text-small text-[var(--text-muted)]">{children}</div>
    </div>
  );
}

const STEPS: StepDef[] = [
  {
    id: "info",
    label: "Basic Info",
    center: <Panel title="Name and description">Contract Analyst reads contracts and flags terms outside the standard playbook.</Panel>,
    rightPanel: <Panel title="Tips">A clear name and one sentence on what the agent does help people find it.</Panel>,
  },
  {
    id: "prompt",
    label: "Prompt",
    publishRequired: true,
    center: (
      <div className="p-4">
        <PromptView prompt={PROMPT} />
      </div>
    ),
    rightPanel: <Panel title="Prompt builder">Describe a change and the builder drafts it into the prompt.</Panel>,
  },
  { id: "alignment", label: "Alignment", publishRequired: true, center: <Panel title="Alignment anchors">indemnity, liability, renewal, termination</Panel>, rightPanel: null },
  { id: "evals", label: "Evals", center: <Panel title="Evals">No eval cases yet.</Panel>, rightPanel: null },
];

function Shell({ pageState }: { pageState: AgentPageState }) {
  const [step, setStep] = useState<StepId>("prompt");
  const [selected, setSelected] = useState<number | null>(null);
  return (
    <div className="flex h-[720px] w-full">
      <AgentBuilderShell
        pageState={pageState}
        selectedVersion={selected != null ? `v${selected}` : null}
        breadcrumb={{ agentName: "Contract Analyst", toolAgent: false }}
        headVersion="v4"
        lastEditedLabel="2h ago"
        onEdit={() => {}}
        onSaveDraft={pageState === "draft-editor" ? () => {} : undefined}
        onPublish={pageState === "draft-editor" ? () => {} : undefined}
        onAbandon={pageState === "draft-editor" ? () => {} : undefined}
        onFork={() => {}}
        onOpenInChat={() => {}}
        versionRail={
          <AgentVersionRail
            versions={STORY_VERSIONS}
            drafts={STORY_DRAFTS}
            pageState={pageState}
            selectedVersion={selected}
            onSelectVersion={setSelected}
            onEdit={() => {}}
          />
        }
        identity={
          <div className="flex items-center gap-2 px-4 py-3">
            <AgentGlyph iconName="Scale" color="#0d9488" />
            <span className="text-body font-medium text-[var(--text-primary)]">Contract Analyst</span>
          </div>
        }
        steps={STEPS}
        activeStep={step}
        onStepChange={setStep}
        publishedView={
          pageState === "published-view"
            ? {
                basicInfo: <Panel title="Basic info">Reads contracts and flags terms outside the standard playbook.</Panel>,
                prompt: (
                  <div className="p-4">
                    <PromptView prompt={PROMPT} />
                  </div>
                ),
                anchors: <Panel title="Alignment anchors">indemnity, liability, renewal, termination</Panel>,
              }
            : undefined
        }
      />
    </div>
  );
}

const meta = {
  title: "Features/Agent/AgentBuilderShell",
  parameters: { router: { initialEntries: ["/agents/agent-legal"] } },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Editing a draft: the header with Save and Publish, the steps, and the version rail. */
export const DraftEditor: Story = { render: () => <Shell pageState="draft-editor" /> };

/** A published agent: basic info and anchors on the left, the prompt on the right. */
export const PublishedView: Story = { render: () => <Shell pageState="published-view" /> };
