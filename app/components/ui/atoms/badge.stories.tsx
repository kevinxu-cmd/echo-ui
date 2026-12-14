import type { Meta, StoryObj } from "@storybook/react-vite";

import { Badge } from "./badge";

const VARIANTS = ["neutral", "success", "warning", "info", "danger"] as const;
const SIZES = ["sm", "md"] as const;

const meta = {
  title: "Atoms/Badge",
  component: Badge,
  args: { children: "Badge", variant: "neutral", size: "md" },
  argTypes: {
    variant: { control: "select", options: VARIANTS },
    size: { control: "inline-radio", options: SIZES },
  },
} satisfies Meta<typeof Badge>;
export default meta;

type Story = StoryObj<typeof meta>;

// The docs have no controls panel, and Matrix already shows the default.
export const Playground: Story = { tags: ["!docs"] };

/** Every variant at both sizes. */
export const Matrix: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-wrap items-center gap-2">
          <span className="w-6 text-small text-[var(--text-muted)]">{size}</span>
          {VARIANTS.map((variant) => (
            <Badge key={variant} variant={variant} size={size}>
              {variant}
            </Badge>
          ))}
        </div>
      ))}
    </div>
  ),
};
