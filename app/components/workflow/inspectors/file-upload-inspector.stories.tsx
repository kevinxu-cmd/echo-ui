import type { Meta, StoryObj } from "@storybook/react-vite";

import { WorkflowFileUploadInspectorPanel } from "./file-upload-inspector";
import { noop } from "./inspector-story-fixtures";

function Drawer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-[380px] flex-col overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]">
      {children}
    </div>
  );
}

const meta = {
  title: "Features/Workflow/Inspectors/FileUploadInspector",
  component: WorkflowFileUploadInspectorPanel,
  decorators: [
    (Story) => (
      <Drawer>
        <Story />
      </Drawer>
    ),
  ],
  args: { nodeId: "f1", onPromptChange: noop },
} satisfies Meta<typeof WorkflowFileUploadInspectorPanel>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A file upload step: whoever runs the workflow attaches the file. */
export const Upload: Story = {};

/** A file download step, with the instruction for where the file goes. */
export const FileDownload: Story = {
  args: { download: true, prompt: "Save the signed contract to the Legal folder." },
};
