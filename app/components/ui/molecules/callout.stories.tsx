import type { Meta, StoryObj } from "@storybook/react-vite";
import { ShieldAlert } from "lucide-react";

import { Button } from "../atoms/button";
import { Callout } from "./callout";

const meta = {
  title: "Molecules/Callout",
  component: Callout,
  args: { tone: "danger", children: "Could not reach Google Drive. Check the connection and try again." },
  argTypes: {
    tone: { control: "inline-radio", options: ["info", "success", "warning", "danger", "neutral"] },
    variant: { control: "inline-radio", options: ["box", "inline"] },
    size: { control: "inline-radio", options: ["sm", "md"] },
    announce: { control: "inline-radio", options: ["alert", "status", "off"] },
  },
  decorators: [
    (Story) => (
      <div className="w-[480px] max-w-full">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Callout>;
export default meta;

type Story = StoryObj<typeof meta>;

export const Playground: Story = {};

/** A titled error with a body and an action, as the Marketplace listing dialog shows. */
export const WithTitleAndAction: Story = {
  args: {
    tone: "danger",
    icon: <ShieldAlert />,
    title: "Remove this before listing",
    children: "Editing the workflow means publishing a new version, and listing that one instead.",
    action: (
      <Button variant="outline" size="xs">
        Open the draft
      </Button>
    ),
  },
};

function Gallery() {
  return (
    <div className="flex flex-col gap-3">
      <Callout tone="info" announce="off">
        The secret selects the workflow; an optional JSON object body becomes the run input.
      </Callout>
      <Callout tone="success">Connected to Google Drive. Files sync every 15 minutes.</Callout>
      <Callout tone="warning">Name the workflow before publishing.</Callout>
      <Callout tone="danger">Could not reach Google Drive. Check the connection and try again.</Callout>
      <Callout tone="neutral" announce="off" title="Another workflow is called Invoice Intake">
        It came from a different draft, so the two are unrelated and will sit side by side.
      </Callout>
      <Callout tone="warning" title="Finish before publishing">
        Add a description and at least one golden case.
      </Callout>
      <Callout tone="danger" title="The workflow can't be published yet">
        <ul className="m-0 flex list-disc flex-col gap-0.5 pl-4">
          <li>The trigger has no schedule.</li>
          <li>Step 3 has no agent assigned.</li>
        </ul>
      </Callout>
      <Callout tone="info" title="Copy the secret now">
        It is shown only once. You can rotate it later from the published page.
      </Callout>
      <Callout tone="success" title="Published" icon={null}>
        Version 4 is live for everyone in the workspace.
      </Callout>
      <Callout size="md" tone="danger">
        Could not load your connections. Refresh the page to try again.
      </Callout>
      <div className="flex flex-col gap-2 pt-2">
        <Callout variant="inline" size="md" tone="danger">
          Could not load this round.
        </Callout>
        <Callout variant="inline" tone="danger">
          That key was rejected by the provider.
        </Callout>
        <Callout variant="inline" tone="warning">
          This version has unsaved edits.
        </Callout>
        <Callout variant="inline" tone="success">
          Saved a moment ago.
        </Callout>
        <Callout variant="inline" tone="info" announce="off">
          Changes apply to new runs only.
        </Callout>
      </div>
    </div>
  );
}

/** Every tone, untitled, titled, the md page banner, and inline lines. */
export const AllTones: Story = { render: () => <Gallery /> };

export const AllTonesDark: Story = { render: () => <Gallery />, globals: { theme: "dark" } };
