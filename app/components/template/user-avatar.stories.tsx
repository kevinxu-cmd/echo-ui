import type { Meta, StoryObj } from "@storybook/react-vite";

import { UserAvatar, type UserAvatarIdentity } from "./user-avatar";

const PHOTO =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112"><rect width="112" height="112" fill="#0d9488"/><circle cx="56" cy="44" r="20" fill="#fff"/><path d="M20 112c0-20 16-34 36-34s36 14 36 34z" fill="#fff"/></svg>`,
  );

// Photos that never load: `.invalid` is a reserved domain that never resolves.
// Each URL is distinct, because the avatar strikes off failed sources by URL.
// A malformed data URI would avoid the lookup, but it fails before the avatar's
// mount effect resets its failed set, so the avatar would keep showing it
// broken: the failure has to arrive after mount to be struck off.
const BROKEN_UPLOAD = "https://example.invalid/upload.png";
const BROKEN_SIGN_IN_PHOTO = "https://example.invalid/sign-in.png";

const JORDAN: UserAvatarIdentity = {
  firstName: "Jordan",
  lastName: "Reyes",
  email: "jordan.reyes@example.com",
};

const meta = {
  title: "Features/Template/UserAvatar",
  component: UserAvatar,
  args: { user: JORDAN, size: 32 },
  argTypes: {
    size: { control: "inline-radio", options: [32, 56] },
    sources: { control: false },
    user: { control: "object" },
  },
} satisfies Meta<typeof UserAvatar>;
export default meta;

type Story = StoryObj<typeof meta>;

// The workbench's controls story; the docs open on the photo and initials side by side.
export const Playground: Story = { tags: ["!docs"] };

/** The avatar shows the person's photo, or their initials when they have none. */
export const PhotoOrInitials: Story = {
  name: "Photo or initials",
  render: () => {
    const user = { firstName: "Jordan", lastName: "Reyes", email: "jordan.reyes@example.com" };
    return (
      <div className="flex items-center gap-3">
        <UserAvatar user={user} sources={[PHOTO]} />
        <UserAvatar user={user} />
      </div>
    );
  },
};

/**
 * Two sizes: 32 pixels, the default, for the account menu at the foot of the
 * sidebar, and 56 pixels for the Profile section of Settings.
 */
export const Sizes: Story = {
  render: () => (
    <div className="flex items-end gap-4">
      <UserAvatar user={JORDAN} sources={[PHOTO]} size={32} />
      <UserAvatar user={JORDAN} sources={[PHOTO]} size={56} />
      <UserAvatar user={JORDAN} size={32} />
      <UserAvatar user={JORDAN} size={56} />
    </div>
  ),
};

/**
 * The initials come from the first and last name, else whichever name there
 * is, else the first letter of the email address. With none of these, the
 * avatar shows U.
 */
export const InitialsFallbacks: Story = {
  name: "How initials are chosen",
  render: () => (
    <div className="flex items-center gap-4">
      {[
        {
          label: "Full name",
          user: { firstName: "Jordan", lastName: "Reyes", email: "jordan.reyes@example.com" },
        },
        { label: "First name", user: { firstName: "Sam", email: "sam@example.com" } },
        { label: "Last name", user: { lastName: "Ortega", email: "ortega@example.com" } },
        { label: "Email only", user: { email: "dana@example.com" } },
        { label: "Nothing", user: {} },
      ].map(({ label, user }) => (
        <div key={label} className="flex flex-col items-center gap-2">
          <UserAvatar user={user} />
          <span className="text-caption text-[var(--text-secondary)]">{label}</span>
        </div>
      ))}
    </div>
  ),
};

/**
 * On the left, the uploaded photo fails to load, so the avatar shows the photo
 * from the sign-in provider instead. On the right, both fail, so it shows the
 * initials.
 */
export const PhotosThatFail: Story = {
  name: "Photos that fail to load",
  render: () => (
    <div className="flex items-center gap-3">
      <UserAvatar user={JORDAN} sources={[BROKEN_UPLOAD, PHOTO]} />
      <UserAvatar user={JORDAN} sources={[BROKEN_UPLOAD, BROKEN_SIGN_IN_PHOTO]} />
    </div>
  ),
};
