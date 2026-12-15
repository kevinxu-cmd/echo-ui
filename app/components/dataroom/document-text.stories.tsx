import type { Meta, StoryObj } from "@storybook/react-vite";

import { DocumentTextDialog } from "./document-text";
import { stubDocumentApi } from "./document-api-story-stub";

const meta = {
  title: "Features/Dataroom/DocumentText",
  // A dialog fixed to the viewport has no height of its own to size the preview by.
  parameters: { docs: { story: { height: 560 } } },
  decorators: [
    (Story) => {
      stubDocumentApi();
      return <Story />;
    },
  ],
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Edit the page and save: the save fails and the error shows under the text. */
export const DocumentText: Story = {
  render: () => <DocumentTextDialog documentId="doc-1" fileName="Master services agreement.pdf" onClose={() => {}} />,
};
