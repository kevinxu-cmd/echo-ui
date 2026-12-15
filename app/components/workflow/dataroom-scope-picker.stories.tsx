import { useState } from "react";
import type { Decorator, Meta, StoryObj } from "@storybook/react-vite";
import { createMemoryRouter, RouterProvider } from "react-router";

import { WHOLE_DATAROOM_SELECTION, type DataroomSelection } from "~/lib/dataroom-selection";
import { DataroomScopePicker } from "./dataroom-scope-picker";
import { PICKER_DATA } from "./run/dataroom-picker-story-fixtures";

/** The picker loads the Data Room itself; answer that request with the fixture. */
const withPickerRoute: Decorator = (Story) => {
  const router = createMemoryRouter(
    [
      { path: "/", element: <Story /> },
      { path: "/api/dataroom-picker", loader: () => PICKER_DATA },
    ],
    { initialEntries: ["/"] },
  );
  return <RouterProvider router={router} />;
};

function Picker() {
  const [value, setValue] = useState<DataroomSelection>(WHOLE_DATAROOM_SELECTION);
  return (
    <div className="w-[360px]">
      <DataroomScopePicker value={value} onChange={setValue} />
    </div>
  );
}

const meta = {
  title: "Features/Workflow/DataroomScopePicker",
  decorators: [withPickerRoute],
  // These stories mount their own router.
  parameters: { router: false },
} satisfies Meta;
export default meta;

type Story = StoryObj<typeof meta>;

/** Which part of the Data Room an agent step may read: all of it, or picked folders and files. */
export const Default: Story = { render: () => <Picker /> };
