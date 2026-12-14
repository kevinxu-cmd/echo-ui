import type { Meta, StoryObj } from "@storybook/react-vite";

import { InviteDialog } from "./invite-dialog";
import { MemberSettingsDialog } from "./member-settings-dialog";
import { NewTeamDialog } from "./new-team-dialog";
import type { Member, Team } from "./types";
import { useUserManagement } from "./use-user-management";

const DAY = 86_400_000;

const TEAMS: Team[] = [
  { id: "t1", name: "Customer Success", createdAt: Date.now() - 120 * DAY },
  { id: "t2", name: "Platform", createdAt: Date.now() - 90 * DAY },
];

function member(id: string, firstName: string, lastName: string, over: Partial<Member> = {}): Member {
  return {
    id,
    firstName,
    lastName,
    email: `${firstName.toLowerCase()}@northwind.io`,
    role: "member",
    status: "active",
    teamIds: [],
    joinedAt: Date.now() - 74 * DAY,
    ...over,
  };
}

const MEMBERS: Member[] = [
  member("u1", "Sam", "Rivera", { role: "admin" }),
  member("u2", "Ada", "Lovelace", { teamIds: ["t1"] }),
  member("u3", "Grace", "Hopper", { teamIds: ["t1", "t2"] }),
  member("u6", "Edsger", "Dijkstra", { teamIds: ["t2"] }),
  member("u7", "Barbara", "Liskov"),
];

// The member dialog lists the person's API keys from the server.
if (typeof window !== "undefined") {
  const original = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).startsWith("/api/api-keys/")) return original(input as RequestInfo, init);
    return Promise.resolve(
      Response.json({
        ok: true,
        data: {
          items: [
            { id: "k1", name: "Notebook sync", key_prefix: "em_live_4f2a", created_at: new Date().toISOString(), last_used_at: null },
          ],
        },
      }),
    );
  }) as typeof window.fetch;
}

type HarnessProps = { dialog: "invite" | "memberSettings" | "newTeam" };

function Harness({ dialog }: HarnessProps) {
  const ctrl = useUserManagement({ members: MEMBERS, teams: TEAMS });
  if (dialog === "invite") {
    return (
      <InviteDialog
        open
        onClose={() => {}}
        teams={TEAMS}
        onInvite={async () => ({ added: 0 })}
        onResult={() => {}}
      />
    );
  }
  if (dialog === "memberSettings") {
    return <MemberSettingsDialog member={ctrl.members[1] ?? null} ctrl={ctrl} onClose={() => {}} />;
  }
  return <NewTeamDialog open onClose={() => {}} members={MEMBERS} onCreate={() => {}} onResult={() => {}} />;
}

const meta = {
  title: "Features/UserManagement/Dialogs",
  component: Harness,
  parameters: { layout: "fullscreen" },
  args: { dialog: "invite" },
} satisfies Meta<typeof Harness>;
export default meta;

type Story = StoryObj<typeof meta>;

/** Invite people: one row per person, with a temporary password, org role and optional team. */
export const Invite: Story = {};

/** Member settings: role, teams, password reset, API keys and access for one person. */
export const MemberSettings: Story = { args: { dialog: "memberSettings" } };

/** Create a team, optionally with members picked from the list. */
export const NewTeam: Story = { args: { dialog: "newTeam" } };
