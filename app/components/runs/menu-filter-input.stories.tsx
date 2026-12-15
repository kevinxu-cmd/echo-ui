import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { MenuFilterInput } from "./menu-filter-input";

const meta = {
  title: "Features/Runs/MenuFilterInput",
  component: MenuFilterInput,
  args: { value: "", onChange: () => {} },
} satisfies Meta<typeof MenuFilterInput>;
export default meta;

type Story = StoryObj<typeof meta>;

function Filter({ initial }: { initial: string }) {
  const [value, setValue] = useState(initial);
  return (
    <div className="w-[260px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-1 shadow-elevation-2">
      <MenuFilterInput value={value} onChange={setValue} />
    </div>
  );
}

/** The filter field at the top of a menu, before anything is typed. */
export const Empty: Story = { render: () => <Filter initial="" /> };

/** With a query typed in. */
export const WithQuery: Story = { render: () => <Filter initial="invoice" /> };
