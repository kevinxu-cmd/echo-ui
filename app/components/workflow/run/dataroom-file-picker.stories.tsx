import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";

import { DataroomFilePicker } from "./dataroom-file-picker";
import { PICKER_DATA } from "./dataroom-picker-story-fixtures";

/** The picker loads the Data Room itself; answer that request with the fixture. */
const withPickerRoute: Decorator = (Story) => {
  const router = createMemoryRouter(
    [
      {
        path: "/",
        element: (
          <div className="w-[360px] rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-2">
            <Story />
          </div>
        ),
      },
      { path: "/api/dataroom-picker", loader: () => PICKER_DATA },
    ],
    { initialEntries: ["/"] },
  );
  return <RouterProvider router={router} />;
};

const meta = {
  title: "Features/Workflow/DataroomFilePicker",
  component: DataroomFilePicker,
  decorators: [withPickerRoute],
  args: { disabled: false, onSelect: () => {} },
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta<typeof DataroomFilePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An upload step picking a file. */
export const PickFile: Story = {};

/** A download step picking the folder to save into. */
export const PickFolder: Story = {
  args: { onSelect: undefined, onSelectFolder: () => {} },
};
