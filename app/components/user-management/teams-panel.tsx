import { useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import type { Member, Team, TeamRole } from "./types";
import { fullName, initials, ROLE_LABEL_KEY } from "./helpers";
import { useTimeZone } from "~/hooks/use-time-zone";
import { formatEditedDate } from "~/utils/format";
import type { UserManagementController } from "./use-user-management";
import { toast } from "~/components/ui/organisms/toaster";
import { RoleBadge } from "./role-badge";
import { Avatar } from "~/components/ui/atoms/avatar";
import { Button } from "~/components/ui/atoms/button";
import { AvatarGroup } from "~/components/ui/molecules/avatar-group";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuScroll,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";

const TEAM_MEMBER_GRID =
  "grid grid-cols-[32px_minmax(0,2fr)_108px_88px_30px] items-center gap-[12px] px-[16px]";

const TEAM_ROLES: TeamRole[] = ["member", "admin"];

export type TeamsPanelProps = {
  ctrl: UserManagementController;
  onNewTeam: () => void;
};

export function TeamsPanel({ ctrl, onNewTeam }: TeamsPanelProps) {
  const { t } = useTranslation("common");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<Team | null>(null);
  // Kept through the confirm's exit animation, so its copy does not blank out as it fades.
  const [deleteOpen, setDeleteOpen] = useState(false);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const setMembership = async (member: Member, team: Team, add: boolean) => {
    const name = fullName(member);
    if (add) {
      const err = await ctrl.assignToTeam(member.id, team.id);
      if (err) toast.error(err);
      else toast.success(t("userManagement.addedToTeam", { name, team: team.name }));
    } else {
      const err = await ctrl.unassignFromTeam(member.id, team.id);
      if (err) toast.error(err);
      else toast(t("userManagement.removedFromTeam", { name, team: team.name }));
    }
  };

  if (ctrl.teams.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-[12px] rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-primary)] px-[24px] py-[56px] text-center">
        <div className="flex size-[52px] items-center justify-center rounded-full bg-[var(--accent-green-tint)] text-[var(--accent-green)]">
          <Lucide.Boxes className="size-[24px]" strokeWidth={1.8} aria-hidden />
        </div>
        <div>
          <p className="text-body font-semibold text-[var(--text-primary)]">
            {t("userManagement.noTeamsYet", "No teams yet")}
          </p>
          <p className="mt-[3px] max-w-[320px] text-small text-[var(--text-secondary)]">
            {t("userManagement.createFirstTeam", "Create your first team to organize members by function.")}
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Lucide.Plus className="size-4" strokeWidth={2} aria-hidden />}
          onClick={onNewTeam}
        >
          {t("userManagement.newTeam", "New team")}
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[12px]">
      {ctrl.teams.map((team, i) => (
        <TeamCard
          key={team.id}
          team={team}
          index={i}
          ctrl={ctrl}
          isOpen={expanded.has(team.id)}
          onToggle={() => toggle(team.id)}
          onDelete={() => {
            setDeleteTarget(team);
            setDeleteOpen(true);
          }}
          onSetMembership={setMembership}
        />
      ))}

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="destructive"
        icon={Lucide.Trash2}
        size="sm"
        onConfirm={async () => {
          if (!deleteTarget) return;
          const memberCount = (ctrl.membersByTeam.get(deleteTarget.id) ?? []).length;
          const err = await ctrl.deleteTeam(deleteTarget.id);
          if (err) {
            toast.error(err);
            // Keeps the confirm open, with its own error line, for a retry.
            throw new Error(err);
          }
          const deleted = t("userManagement.teamDeletedToast", { name: deleteTarget.name });
          toast.success(
            memberCount > 0
              ? `${deleted} · ${t("userManagement.nMembersUnassigned", { count: memberCount })}`
              : deleted,
          );
        }}
        title={t("userManagement.deleteTeamTitle", "Delete team")}
        description={t("userManagement.deleteTeamConfirmDesc", { name: deleteTarget?.name ?? "" })}
        confirmLabel={t("userManagement.deleteTeamBtn", "Delete team")}
      />
    </div>
  );
}

function TeamCard({
  team,
  index,
  ctrl,
  isOpen,
  onToggle,
  onDelete,
  onSetMembership,
}: {
  team: Team;
  index: number;
  ctrl: UserManagementController;
  isOpen: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onSetMembership: (member: Member, team: Team, add: boolean) => Promise<void>;
}) {
  const { t } = useTranslation("common");
  const members = ctrl.membersByTeam.get(team.id) ?? [];
  const addable = ctrl.members.filter((m) => m.status !== "deactivated" && m.role === "member");

  return (
    <div
      className="um-reveal overflow-hidden rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-primary)] shadow-elevation-0"
      style={{ animationDelay: `${Math.min(index, 10) * 30}ms` }}
    >
      <div className="flex items-center gap-[12px] px-[16px] py-[12px]">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          className="flex min-w-0 flex-1 items-center gap-[12px] rounded-[8px] text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <span
            className={`flex size-[26px] shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-tertiary)] text-[var(--text-secondary)] transition-transform duration-base ease-out ${isOpen ? "rotate-90" : ""}`}
          >
            <Lucide.ChevronRight className="size-[16px]" strokeWidth={2} aria-hidden />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-[8px]">
              <p className="truncate text-body font-semibold text-[var(--text-primary)]">
                {team.name}
              </p>
              <span className="shrink-0 rounded-md shadow-elevation-0 bg-[var(--bg-tertiary)] px-[8px] py-[4px] text-caption font-medium text-[var(--text-secondary)]">
                {members.length}
              </span>
            </div>
          </div>
        </button>

        {members.length > 0 ? (
          <AvatarGroup
            size="sm"
            max={5}
            people={members.map((m) => ({ id: m.id, name: fullName(m) || m.email, initials: initials(m) }))}
            aria-label={t("userManagement.teamMembersCount", { count: members.length })}
          />
        ) : null}

        <Menu>
          <MenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Lucide.UserPlus className="size-4" strokeWidth={2} aria-hidden />}
              aria-label={t("userManagement.addMembersTo", { name: team.name })}
            >
              {t("userManagement.addMembers", "Add members")}
            </Button>
          </MenuTrigger>
          <MenuContent align="end" className="min-w-[240px]">
            <MenuLabel>{t("userManagement.addToTeam", { name: team.name })}</MenuLabel>
            {addable.length === 0 ? (
              <p className="px-2.5 py-1.5 text-small text-[var(--text-muted)]">{t("userManagement.noOneToAdd", "No one to add.")}</p>
            ) : (
              <MenuScroll>
                {addable.map((m) => {
                  const inTeam = m.teamIds.includes(team.id);
                  return (
                    <MenuCheckboxItem
                      key={m.id}
                      checked={inTeam}
                      onCheckedChange={(next) => void onSetMembership(m, team, next === true)}
                    >
                      {fullName(m)}
                    </MenuCheckboxItem>
                  );
                })}
              </MenuScroll>
            )}
          </MenuContent>
        </Menu>

        <Menu>
          <MenuTrigger
            aria-label={t("userManagement.actionsFor", { name: team.name })}
            className="flex size-[30px] shrink-0 items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] data-[state=open]:bg-[var(--bg-tertiary)] data-[state=open]:text-[var(--text-primary)]"
          >
            <Lucide.MoreHorizontal className="size-[18px]" strokeWidth={2} aria-hidden />
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem icon={isOpen ? <Lucide.ChevronUp aria-hidden /> : <Lucide.ChevronDown aria-hidden />} onSelect={onToggle}>
              {isOpen ? t("userManagement.collapse", "Collapse") : t("userManagement.viewMembers", "View members")}
            </MenuItem>
            <MenuItem icon={<Lucide.Trash2 aria-hidden />} destructive onSelect={onDelete}>
              {t("userManagement.deleteTeam", "Delete team")}
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      {isOpen && (
        <div className="border-t border-solid border-border-subtle bg-[var(--bg-secondary)]">
          {members.length === 0 ? (
            <p className="px-[16px] py-[14px] text-small text-[var(--text-muted)]">{t("userManagement.noMembersInTeam", "No members in this team yet.")}</p>
          ) : (
            <>
              <div className={`${TEAM_MEMBER_GRID} py-[6px]`}>
                <span />
                <span className="text-caption font-medium uppercase text-[var(--text-secondary)]">
                  {t("userManagement.name", "Name")}
                </span>
                <span className="text-caption font-medium uppercase text-[var(--text-secondary)]">
                  {t("userManagement.teamRole")}
                </span>
                <span className="text-caption font-medium uppercase text-[var(--text-secondary)]">
                  {t("userManagement.joined", "Joined")}
                </span>
                <span />
              </div>
              {members.map((m) => (
                <TeamMemberRow key={m.id} member={m} team={team} ctrl={ctrl} onSetMembership={onSetMembership} />
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function TeamMemberRow({
  member,
  team,
  ctrl,
  onSetMembership,
}: {
  member: Member;
  team: Team;
  ctrl: UserManagementController;
  onSetMembership: (member: Member, team: Team, add: boolean) => Promise<void>;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const name = fullName(member);
  const teamRole = member.teamRoles?.[team.id] ?? "member";

  return (
    <div
      className={`${TEAM_MEMBER_GRID} py-[10px] [&:not(:last-child)]:border-b [&:not(:last-child)]:border-solid [&:not(:last-child)]:border-border-subtle`}
    >
      <Avatar
        name={name || member.email}
        initials={initials(member)}
        size="md"
        className={member.status === "deactivated" ? "opacity-55" : undefined}
      />
      <div className="min-w-0">
        <p className="truncate text-body font-medium text-[var(--text-primary)]">{name}</p>
        <p className="truncate text-small leading-[16px] text-[var(--text-muted)]">{member.email}</p>
      </div>
      <div className="min-w-0">
        <Menu>
          <MenuTrigger
            aria-label={t("userManagement.changeTeamRoleFor", { name })}
            className="rounded-md transition-opacity duration-fast ease-out hover:opacity-80 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <RoleBadge role={teamRole} withChevron />
          </MenuTrigger>
          <MenuContent align="start" className="min-w-0">
            <MenuLabel>{t("userManagement.changeTeamRole")}</MenuLabel>
            <MenuRadioGroup
              value={teamRole}
              onValueChange={async (value) => {
                const role = value as TeamRole;
                if (role === teamRole) return;
                const err = await ctrl.setTeamRole(member.id, team.id, role);
                if (err) toast.error(err);
                else toast(t("userManagement.isNowTeamRole", { name, role: t(ROLE_LABEL_KEY[role]) }));
              }}
            >
              {TEAM_ROLES.map((role) => (
                // No truncate: its overflow clip cuts off the badge's shadow outline.
                <MenuRadioItem key={role} value={role} truncate={false}>
                  <RoleBadge role={role} />
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      </div>
      <Tooltip label={formatEditedDate(member.joinedAt, timeZone)}>
        <span className="truncate text-small text-[var(--text-secondary)]">
          {formatEditedDate(member.joinedAt, timeZone)}
        </span>
      </Tooltip>
      <div className="flex items-center justify-end">
        <button
          type="button"
          aria-label={t("userManagement.removeFromTeam", { name, team: team.name })}
          onClick={() => void onSetMembership(member, team, false)}
          className="flex size-[30px] shrink-0 items-center justify-center rounded-[8px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--accent-red)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          <Lucide.X className="size-[15px]" strokeWidth={2} aria-hidden />
        </button>
      </div>
    </div>
  );
}
