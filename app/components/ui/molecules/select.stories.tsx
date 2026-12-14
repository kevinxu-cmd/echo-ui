import type { Meta, StoryObj } from "@storybook/react-vite";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

const FRUITS = ["Apple", "Banana", "Blueberry", "Grapes", "Pineapple"];

function Options() {
  return (
    <>
      {FRUITS.map((fruit) => (
        <SelectItem key={fruit} value={fruit}>
          {fruit}
        </SelectItem>
      ))}
    </>
  );
}

const meta = {
  title: "Molecules/Select",
  component: Select,
  decorators: [
    (Story) => (
      <div className="w-[240px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Select>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Click the field to open the list. A check marks the selected option. */
export const Default: Story = {
  parameters: { docs: { story: { height: 264 } } },
  render: () => (
    <Select defaultValue="Apple">
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <Options />
      </SelectContent>
    </Select>
  ),
};

// Open on mount, for the Storybook canvas. The docs leave it out, because a
// list that opens on mount pulls the reader's focus into its preview; Default
// is the same field, with room to open it.
export const Open: Story = {
  tags: ["!docs"],
  render: () => (
    <Select defaultOpen defaultValue="Apple">
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <Options />
      </SelectContent>
    </Select>
  ),
};

/** With no value, `SelectValue` shows its `placeholder` in the muted text color. */
export const Placeholder: Story = {
  parameters: { docs: { story: { height: 264 } } },
  render: () => (
    <Select>
      <SelectTrigger aria-label="Fruit">
        <SelectValue placeholder="Select a fruit" />
      </SelectTrigger>
      <SelectContent>
        <Options />
      </SelectContent>
    </Select>
  ),
};

/** `sm` (32px) and `md` (36px, the default), the same heights as `Input`. */
export const Sizes: Story = {
  parameters: { docs: { story: { height: 304 } } },
  render: () => (
    <div className="flex flex-col gap-3">
      <Select defaultValue="Apple">
        <SelectTrigger size="sm" aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <Options />
        </SelectContent>
      </Select>
      <Select defaultValue="Apple">
        <SelectTrigger size="md" aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <Options />
        </SelectContent>
      </Select>
    </div>
  ),
};

/** `invalid` on the trigger shows the error border and sets `aria-invalid`. */
export const Invalid: Story = {
  parameters: { docs: { story: { height: 264 } } },
  render: () => (
    <Select>
      <SelectTrigger invalid aria-label="Fruit">
        <SelectValue placeholder="Required field" />
      </SelectTrigger>
      <SelectContent>
        <Options />
      </SelectContent>
    </Select>
  ),
};

/** `disabled` on `Select` dims the field and stops it from opening. */
export const Disabled: Story = {
  render: () => (
    <Select disabled defaultValue="Apple">
      <SelectTrigger aria-label="Fruit">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <Options />
      </SelectContent>
    </Select>
  ),
};

/** A disabled option dims, keeps its place, and is skipped by the keyboard and the pointer. */
export const DisabledItem: Story = {
  render: () => (
    <Select defaultOpen defaultValue="Apple">
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="Apple">Apple</SelectItem>
        <SelectItem value="Banana" disabled>
          Banana (out of season)
        </SelectItem>
        <SelectItem value="Blueberry">Blueberry</SelectItem>
      </SelectContent>
    </Select>
  ),
};
