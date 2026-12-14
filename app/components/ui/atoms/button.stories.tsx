import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRight, Plus, Trash2 } from "lucide-react";

import { Button } from "./button";

const meta = {
  title: "Atoms/Button",
  component: Button,
  args: { children: "Button" },
  argTypes: {
    variant: {
      control: "select",
      options: ["primary", "secondary", "outline", "destructive", "link"],
    },
    size: { control: "select", options: ["xs", "sm", "md", "icon", "icon-sm"] },
    shape: { control: "select", options: ["square", "round"] },
    isLoading: { control: "boolean" },
    disabled: { control: "boolean" },
  },
} satisfies Meta<typeof Button>;
export default meta;

type Story = StoryObj<typeof meta>;

// The docs have no controls panel, and Variants already shows the default.
export const Playground: Story = { tags: ["!docs"] };

const VARIANTS = ["primary", "secondary", "outline", "destructive", "link"] as const;

/** The five variants side by side. Most views need only `primary` and `secondary`. */
export const Variants: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      {VARIANTS.map((variant) => (
        <Button key={variant} variant={variant}>
          {variant}
        </Button>
      ))}
    </div>
  ),
};

/** Each variant at the `xs`, `sm`, `md`, and `icon` sizes, then disabled and loading. */
export const Matrix: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      {VARIANTS.map((variant) => (
        <div key={variant} className="flex flex-wrap items-center gap-2">
          <Button variant={variant} size="xs">
            xs
          </Button>
          <Button variant={variant} size="sm">
            sm
          </Button>
          <Button variant={variant} size="md">
            md
          </Button>
          <Button variant={variant} size="icon" aria-label="icon">
            <Plus aria-hidden className="size-5" />
          </Button>
          <Button variant={variant} disabled>
            disabled
          </Button>
          <Button variant={variant} isLoading>
            loading
          </Button>
        </div>
      ))}
    </div>
  ),
};

/**
 * `leftIcon` and `rightIcon` place an icon before or after the label. Size
 * icons at 16px and mark them `aria-hidden`, since the label already names the
 * action.
 */
export const WithIcons: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2">
      <Button leftIcon={<Plus aria-hidden className="size-4" />}>Create</Button>
      <Button variant="outline" rightIcon={<ArrowRight aria-hidden className="size-4" />}>
        Continue
      </Button>
      <Button variant="destructive" leftIcon={<Trash2 aria-hidden className="size-4" />}>
        Delete
      </Button>
    </div>
  ),
};

/** `shape="round"` makes a pill, or a circle at the `icon` size. `square` is the default. */
export const Shapes: Story = {
  render: () => (
    <div className="flex items-center gap-2">
      <Button shape="square">Square</Button>
      <Button shape="round">Round</Button>
      <Button shape="round" size="icon" aria-label="Add">
        <Plus aria-hidden className="size-5" />
      </Button>
    </div>
  ),
};

/**
 * `isLoading` swaps the leading icon for a spinner and disables the button, so
 * you do not need to manage `disabled` alongside it.
 */
export const Loading: Story = {
  args: { isLoading: true, children: "Saving" },
};

/**
 * A disabled button should be rare. If the reason it is disabled is not obvious
 * from the rest of the screen, leave it enabled and explain the problem when it
 * is pressed.
 */
export const Disabled: Story = {
  args: { disabled: true, children: "Disabled" },
};

/** `asChild` gives a link the button's styles; here, the `link` variant on an anchor. */
export const AsChildLink: Story = {
  name: "As child (link)",
  render: () => (
    <Button asChild variant="link">
      <a href="#storybook-root">Anchor rendered as a Button</a>
    </Button>
  ),
};

/** Icon-only squares: `icon` (36px) pairs with `md`, `icon-sm` (32px) with `sm`. */
export const IconSizes: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      {VARIANTS.filter((variant) => variant !== "link").map((variant) => (
        <div key={variant} className="flex items-center gap-2">
          <Button variant={variant} size="sm" leftIcon={<Plus aria-hidden className="size-4" />}>
            sm
          </Button>
          <Button variant={variant} size="icon-sm" aria-label="Add">
            <Plus aria-hidden className="size-4" />
          </Button>
          <Button variant={variant} size="icon" aria-label="Add">
            <Plus aria-hidden className="size-5" />
          </Button>
          <Button variant={variant} size="icon-sm" aria-label="Add" disabled>
            <Plus aria-hidden className="size-4" />
          </Button>
        </div>
      ))}
    </div>
  ),
};
