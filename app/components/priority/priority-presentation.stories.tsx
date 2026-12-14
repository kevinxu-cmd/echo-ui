import type { Meta, StoryObj } from "@storybook/react-vite";
import { useTranslation } from "react-i18next";

import type { PriorityKind } from "~/lib/priority-types";
import { KIND_PRESENTATION, StatusDot, WorkflowStatusIndicator } from "./priority-presentation";

const meta = {
  title: "Features/Priority/PriorityPresentation",
  component: WorkflowStatusIndicator,
  args: { status: "running" },
  argTypes: {
    status: { control: "inline-radio", options: ["running", "waiting", "failed", "idle"] },
  },
} satisfies Meta<typeof WorkflowStatusIndicator>;
export default meta;

type Story = StoryObj<typeof meta>;

// The workbench's controls story; Workflow statuses shows every state in the docs.
export const Playground: Story = { tags: ["!docs"] };

/**
 * `WorkflowStatusIndicator` shows a workflow's state as a dot and a label, as
 * in the workflow library's list and on workflow cards.
 */
export const WorkflowStatuses: Story = {
  name: "Workflow statuses",
  render: () => (
    <div className="flex flex-col gap-2">
      <WorkflowStatusIndicator status="running" />
      <WorkflowStatusIndicator status="waiting" />
      <WorkflowStatusIndicator status="failed" />
      <WorkflowStatusIndicator status="idle" />
    </div>
  ),
};

/**
 * The four kinds of item in the Priority list, each with its `StatusDot`. The
 * dot is decorative, so always name the state beside it.
 */
export const AttentionKinds: Story = {
  name: "Priority list items",
  render: function PriorityListItems() {
    const { t } = useTranslation();
    return (
      <div className="flex flex-col gap-2">
        {(Object.keys(KIND_PRESENTATION) as PriorityKind[]).map((kind) => {
          const { token, labelKey } = KIND_PRESENTATION[kind];
          return (
            <span key={kind} className="flex items-center gap-[6px]">
              <StatusDot token={token} />
              <span className="text-small text-[var(--text-secondary)]">{t(labelKey)}</span>
            </span>
          );
        })}
      </div>
    );
  },
};

// The bare dots, for checking the palette at a glance. The docs show the same
// dots with their labels above.
export const Dots: Story = {
  tags: ["!docs"],
  render: () => (
    <div className="flex items-center gap-3">
      {Object.values(KIND_PRESENTATION).map(({ token }) => (
        <StatusDot key={token} token={token} />
      ))}
    </div>
  ),
};
