import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }));
vi.mock("~/components/ui/organisms/toaster", () => ({ toast }));

import { InviteDialog } from "./invite-dialog";
import { MemberSettingsDialog } from "./member-settings-dialog";
import { MembersTable } from "./members-table";
import type { Member, Team } from "./types";
import { useUserManagement } from "./use-user-management";

function member(id: string, firstName: string, lastName: string, over: Partial<Member> = {}): Member {
  return {
    id,
    firstName,
    lastName,
    email: `${firstName.toLowerCase()}@northwind.io`,
    role: "member",
    status: "active",
    teamIds: [],
    joinedAt: 0,
    ...over,
  };
}

const MEMBERS = [member("u1", "Ada", "Lovelace"), member("u2", "Grace", "Hopper"), member("u3", "Sam", "Rivera", { role: "admin" })];
const TEAMS: Team[] = [{ id: "t1", name: "Platform", createdAt: 0 }];

/** Every write the controller makes, and what the next one answers. */
let fetchMock: ReturnType<typeof vi.fn>;
let reply: { ok: boolean; error?: string } = { ok: true };

beforeEach(() => {
  reply = { ok: true };
  fetchMock = vi.fn(async (url: string) =>
    Response.json(String(url).startsWith("/api/api-keys/") ? { ok: true, data: { items: [] } } : { ...reply, data: {} }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function writes() {
  return fetchMock.mock.calls
    .filter(([, init]) => init?.method && init.method !== "GET")
    .map(([url, init]) => `${init.method} ${url} ${init.body ?? ""}`.trim());
}

function Table() {
  const ctrl = useUserManagement({ members: MEMBERS, teams: TEAMS });
  return <MembersTable ctrl={ctrl} currentUserId={null} onInviteClick={() => {}} onMemberSettings={() => {}} />;
}

describe("MembersTable", () => {
  it("changes a role from the role menu", async () => {
    const user = userEvent.setup();
    render(<Table />);
    await user.click(screen.getByRole("button", { name: "Change role for Ada Lovelace" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Admin" }));
    await waitFor(() => expect(writes()).toEqual(['PATCH /api/entity/members/u1 {"is_org_admin":true}']));
  });

  it("shows the bulk bar for a selection and sets the role of every selected person", async () => {
    const user = userEvent.setup();
    render(<Table />);
    await user.click(screen.getByRole("checkbox", { name: "Select Ada Lovelace" }));
    await user.click(screen.getByRole("checkbox", { name: "Select Grace Hopper" }));
    const toolbar = screen.getByRole("toolbar", { name: "Bulk actions" });
    expect(toolbar).toHaveTextContent("2 selected");
    await user.click(within(toolbar).getByRole("button", { name: "Change role" }));
    await user.click(await screen.findByRole("menuitem", { name: "Admin" }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(toast).toHaveBeenCalledWith("2 people set to Admin");
  });

  it("removes a person through a destructive confirm that stays open on failure", async () => {
    const user = userEvent.setup();
    render(<Table />);
    const actions = screen.getByRole("button", { name: "Actions for Ada Lovelace" });
    const openConfirm = async () => {
      await user.click(actions);
      await user.click(await screen.findByRole("menuitem", { name: "Remove from organization" }));
      return screen.findByRole("dialog", { name: "Remove person" });
    };

    let confirm = await openConfirm();
    // A destructive confirm starts on Cancel, so a stray Enter cannot remove anyone. Opened from a
    // menu row, focus lands a frame later, once the closing menu has let go of it.
    await waitFor(() => expect(within(confirm).getByRole("button", { name: "Cancel" })).toHaveFocus());
    await user.click(within(confirm).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    // Focus goes back to the menu that opened it, not to the page.
    expect(actions).toHaveFocus();
    expect(writes()).toEqual([]);

    confirm = await openConfirm();
    reply = { ok: false, error: "Cannot remove the last admin" };
    await user.click(within(confirm).getByRole("button", { name: "Remove" }));
    expect(await within(confirm).findByRole("alert")).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith("Cannot remove the last admin");

    reply = { ok: true };
    await user.click(within(confirm).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith("Ada Lovelace removed");
    expect(screen.queryByRole("button", { name: "Actions for Ada Lovelace" })).not.toBeInTheDocument();
  });
});

describe("MemberSettingsDialog", () => {
  function Settings() {
    const ctrl = useUserManagement({ members: MEMBERS, teams: TEAMS });
    return <MemberSettingsDialog member={ctrl.members[0] ?? null} ctrl={ctrl} onClose={() => {}} />;
  }

  it("stacks its remove confirm on top, and Escape closes only the confirm", async () => {
    const user = userEvent.setup();
    render(<Settings />);
    const settings = screen.getByRole("dialog", { name: "Member settings" });
    await user.click(within(settings).getByRole("button", { name: "Remove from organization" }));
    expect(await screen.findByRole("dialog", { name: "Remove person" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Remove person" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Member settings" })).toBeInTheDocument();
    expect(within(settings).getByRole("button", { name: "Remove from organization" })).toHaveFocus();
  });
});

describe("InviteDialog", () => {
  it("invites with no team by default and with the picked team once one is chosen", async () => {
    const user = userEvent.setup();
    const onInvite = vi.fn(async () => ({ added: 1 }));
    const { rerender } = render(<InviteDialog open teams={TEAMS} onClose={() => {}} onInvite={onInvite} onResult={() => {}} />);
    await user.type(screen.getByRole("textbox", { name: "Email address" }), "ada@northwind.io");
    await user.type(screen.getByLabelText("Temporary password"), "Correct-horse-9");
    await user.click(screen.getByRole("button", { name: "Add user" }));
    await waitFor(() => expect(onInvite).toHaveBeenCalledTimes(1));
    expect(onInvite.mock.calls[0]).toEqual([[expect.objectContaining({ teamId: null })]]);

    rerender(<InviteDialog open={false} teams={TEAMS} onClose={() => {}} onInvite={onInvite} onResult={() => {}} />);
    rerender(<InviteDialog open teams={TEAMS} onClose={() => {}} onInvite={onInvite} onResult={() => {}} />);
    await user.type(await screen.findByRole("textbox", { name: "Email address" }), "grace@northwind.io");
    await user.type(screen.getByLabelText("Temporary password"), "Correct-horse-9");
    await user.click(screen.getByRole("combobox", { name: "Team" }));
    await user.click(await screen.findByRole("option", { name: "Platform" }));
    await user.click(screen.getByRole("button", { name: "Add user" }));
    await waitFor(() => expect(onInvite).toHaveBeenCalledTimes(2));
    expect(onInvite.mock.calls[1]).toEqual([[expect.objectContaining({ teamId: "t1", teamRole: "member" })]]);
  });
});
