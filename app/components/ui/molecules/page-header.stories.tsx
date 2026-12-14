import type { Meta, StoryObj } from "@storybook/react-vite";
import { Plus, Settings } from "lucide-react";

import { Badge } from "../atoms/badge";
import { Button } from "../atoms/button";
import { Heading } from "../atoms/text";
import { PageHeader } from "./page-header";

// PageHeader is slot-based: `leading`, `trailing`, and optional `center` and
// `banner`. It spans its container, as it spans a page, so the stories set no
// width of their own.
const meta = {
  title: "Molecules/PageHeader",
  component: PageHeader,
} satisfies Meta<typeof PageHeader>;
export default meta;

type Story = StoryObj<typeof meta>;

/** A title and one primary action. */
export const Default: Story = {
  args: {
    leading: (
      <Heading level={2} size="h7">
        Agents
      </Heading>
    ),
    trailing: <Button leftIcon={<Plus aria-hidden className="size-4" />}>New agent</Button>,
  },
};

/** A title with a status badge beside it, and several actions: one primary, the rest secondary. */
export const WithMultipleActions: Story = {
  args: {
    leading: (
      <div className="flex items-center gap-2">
        <Heading level={2} size="h7">
          Customer Support Bot
        </Heading>
        <Badge variant="success" size="sm">
          Published
        </Badge>
      </div>
    ),
    trailing: (
      <>
        <Button variant="secondary" size="icon" aria-label="Settings">
          <Settings aria-hidden className="size-4" />
        </Button>
        <Button variant="secondary">Discard</Button>
        <Button>Save</Button>
      </>
    ),
  },
};

/**
 * `center` holds a mode switch. It is centered over the whole bar, so it stays
 * put even though the two sides have different widths.
 */
export const WithCenter: Story = {
  args: {
    leading: (
      <Heading level={2} size="h7">
        Order intake workflow
      </Heading>
    ),
    center: (
      <div className="flex items-center rounded-md bg-[var(--bg-tertiary)] p-[3px]" role="presentation">
        <span className="rounded-[8px] bg-[var(--bg-primary)] px-3 py-1 text-small font-medium text-[var(--text-primary)] shadow-elevation-1">
          Canvas
        </span>
        <span className="px-3 py-1 text-small text-[var(--text-secondary)]">Eval</span>
        <span className="px-3 py-1 text-small text-[var(--text-secondary)]">Run</span>
      </div>
    ),
    trailing: (
      <>
        <Button variant="secondary">Discard</Button>
        <Button>Save</Button>
      </>
    ),
  },
};

/** `banner` renders directly below the bar, here for a save error. */
export const WithBanner: Story = {
  args: {
    leading: (
      <Heading level={2} size="h7">
        Draft agent
      </Heading>
    ),
    trailing: <Button>Publish</Button>,
    banner: (
      <div className="mt-2 rounded-md border border-solid border-[var(--accent-red)]/30 bg-[var(--accent-red-tint)] px-3 py-2 text-small text-[var(--accent-red)]">
        Something went wrong while saving. Retry.
      </div>
    ),
  },
};
