import type { Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";

import { AttachUrlDialog } from "./dataroom-attach-url-dialog";

const meta = {
  title: "Features/Dataroom/AttachUrlDialog",
  component: AttachUrlDialog,
  args: {
    documentId: "f-contract",
    documentName: "Master services agreement.pdf",
    currentUrl: null,
    onClose: () => {},
  },
  decorators: [
    (Story) => {
      // Never answers, so Save holds its pending state for review.
      const router = createMemoryRouter([
        { id: "root", path: "*", element: <Story />, action: () => new Promise(() => {}) },
      ]);
      return <RouterProvider router={router} />;
    },
  ],
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof AttachUrlDialog>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Empty: Story = {};

/** Editing a source that is already attached. */
export const WithCurrentUrl: Story = {
  args: { currentUrl: "https://contracts.northwind.example/msa-2026" },
};
