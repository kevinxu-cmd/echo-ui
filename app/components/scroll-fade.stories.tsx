import type { Meta, StoryObj } from "@storybook/react-vite";

import { ScrollFade } from "./scroll-fade";

// Under jsdom there is no layout, so the fade only shows in a real browser.
// The fade masks the whole element, border and background included, so each
// story frames the scroller in a bordered box rather than styling it directly.
const meta = {
  title: "Features/ScrollFade",
  component: ScrollFade,
  argTypes: { children: { control: false }, scrollRef: { control: false } },
} satisfies Meta<typeof ScrollFade>;
export default meta;

type Story = StoryObj<typeof meta>;

const rows = Array.from({ length: 24 }, (_, i) => `Row ${i + 1}`);

const chips = [
  "Legal",
  "Finance",
  "Sales",
  "Support",
  "People",
  "Engineering",
  "Data",
  "Operations",
  "Marketing",
  "Security",
  "Procurement",
  "Compliance",
];

/**
 * A list taller than its box fades at the bottom edge. Scroll it, and the top
 * edge fades too once there is content above.
 */
export const Vertical: Story = {
  render: () => (
    <div className="w-[280px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
      <ScrollFade className="h-[240px] overflow-y-auto p-3">
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row} className="text-body text-[var(--text-primary)]">
              {row}
            </li>
          ))}
        </ul>
      </ScrollFade>
    </div>
  ),
};

/**
 * With `axis="horizontal"`, the fade rides the left and right edges instead,
 * for a sideways scroller such as a row of chips.
 */
export const Horizontal: Story = {
  render: () => (
    <div className="w-[320px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
      <ScrollFade axis="horizontal" className="overflow-x-auto p-3">
        <div className="flex w-max gap-2">
          {chips.map((chip) => (
            <span
              key={chip}
              className="shrink-0 rounded-[8px] bg-[var(--bg-tertiary)] px-3 py-1.5 text-small text-[var(--text-primary)]"
            >
              {chip}
            </span>
          ))}
        </div>
      </ScrollFade>
    </div>
  ),
};

/** Content that fits in the box has no fade at either edge. */
export const NotScrollable: Story = {
  name: "Content that fits",
  render: () => (
    <div className="w-[280px] rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
      <ScrollFade className="h-[240px] overflow-y-auto p-3">
        <ul className="flex flex-col gap-2">
          {rows.slice(0, 3).map((row) => (
            <li key={row} className="text-body text-[var(--text-primary)]">
              {row}
            </li>
          ))}
        </ul>
      </ScrollFade>
    </div>
  ),
};
