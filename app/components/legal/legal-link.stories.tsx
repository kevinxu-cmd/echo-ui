import type { Meta, StoryObj } from "@storybook/react-vite";

import { LegalLink } from "./legal-link";

// LegalLink is not used in the app yet: the sign-up consent line is plain text
// until the legal pages are published.
const meta = {
  title: "Features/Legal/LegalLink",
  component: LegalLink,
  args: { children: "Terms of Service" },
} satisfies Meta<typeof LegalLink>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Inside a sentence, such as a consent line, the link sits on the text's baseline. */
export const InASentence: Story = {
  name: "In a sentence",
  render: () => (
    <p className="max-w-[380px] font-body text-small text-[var(--text-primary)]">
      I agree to Echo's <LegalLink>Terms of Service</LegalLink> and{" "}
      <LegalLink>Privacy Policy</LegalLink>.
    </p>
  ),
};

// The workbench's controls story; the docs show the link in a sentence.
export const Playground: Story = { tags: ["!docs"] };
