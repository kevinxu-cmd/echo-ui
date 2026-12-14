import { useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import type { Member, MemberSortKey, Role } from "./types";
import { ASSIGNABLE_ROLES } from "./types";
import { fullName, initials, isProtected, ROLE_LABEL_KEY } from "./helpers";
import { useTimeZone } from "~/hooks/use-time-zone";
import { formatEditedDate } from "~/utils/format";
import type { UserManagementController } from "./use-user-management";
import { toast } from "~/components/ui/organisms/toaster";
import { RoleBadge } from "./role-badge";
import { StatusBadge } from "./status-badge";
import { Avatar } from "~/components/ui/atoms/avatar";
import { Button } from "~/components/ui/atoms/button";
import { Checkbox } from "~/components/ui/atoms/checkbox";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { BulkBar } from "~/components/ui/organisms/data-table/bulk-bar";

const GRID =
  "grid grid-cols-[16px_minmax(0,2fr)_108px_88px_30px] items-center gap-[12px] px-[16px]";

export type MembersTableProps = {
  ctrl: UserManagementController;
  currentUserId: string | null;
  onInviteClick: () => void;
  onMemberSettings: (member: Member) => void;
};

type RemoveTarget = { ids: string[]; name: string };

/**
 * The organization's people as a sortable table of name, org role, and join
 * date, with a checkbox on each row for bulk changes and a menu for each person
 * to open their settings, change their role, deactivate or reactivate them, or
 * remove them. With no people, or none that match the filters, it says so and
 * offers Invite people or Clear filters.
 */
export function MembersTable({ ctrl, currentUserId, onInviteClick, onMemberSettings }: MembersTableProps) {
  const { t } = useTranslation("common");
  const { visible, selectedIds, allVisibleSelected, selectableVisibleIds } = ctrl;
  const [removeTarget, setRemoveTarget] = useState<RemoveTarget | null>(null);
  // Kept through the confirm's exit animation, so its copy does not blank out as it fades.
  const [removeOpen, setRemoveOpen] = useState(false);

  const someSelected = selectedIds.size > 0;
  const indeterminate = someSelected && !allVisibleSelected;
  const plural = (removeTarget?.ids.length ?? 0) > 1;

  const askRemove = (target: RemoveTarget) => {
    setRemoveTarget(target);
    setRemoveOpen(true);
  };

  const confirmRemove = async () => {
    if (!removeTarget) return;
    const err = await ctrl.removeMembers(new Set(removeTarget.ids));
    if (err) {
      toast.error(err);
      // Keeps the confirm open, with its own error line, for a retry.
      throw new Error(err);
    }
    toast.success(
      plural
        ? t("userManagement.peopleRemoved", { count: removeTarget.ids.length })
        : t("userManagement.removed", { name: removeTarget.name }),
    );
  };

  const bulkDeactivate = async (ids: string[]) => {
    let succeeded = 0;
    const errors: string[] = [];
    for (const id of ids) {
      const err = await ctrl.deactivate(id);
      if (err) errors.push(err);
      else succeeded += 1;
    }
    if (succeeded > 0) toast(t("userManagement.peopleDeactivated", { count: succeeded }));
    for (const err of errors) toast.error(err);
    ctrl.clearSelection();
  };

  const bulkSetRole = async (ids: string[], role: Role) => {
    const err = await ctrl.bulkSetRole(new Set(ids), role);
    if (err) toast.error(err);
    else toast(t("userManagement.peopleSetToRole", { count: ids.length, role: t(ROLE_LABEL_KEY[role]) }));
    ctrl.clearSelection();
  };

  return (
    <div className="flex flex-col rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-primary)]">
      {/* Column header */}
      <div className={`${GRID} rounded-t-[12px] border-b border-solid border-border-subtle bg-[var(--bg-secondary)] py-[8px]`}>
        <div className="flex items-center">
          <Checkbox
            checked={allVisibleSelected}
            indeterminate={indeterminate}
            onChange={ctrl.toggleSelectAllVisible}
            ariaLabel={t("userManagement.selectAllRows")}
            disabled={selectableVisibleIds.length === 0}
          />
        </div>
        <SortHeader label={t("userManagement.name", "Name")} col="name" ctrl={ctrl} />
        <SortHeader label={t("userManagement.orgRole", "Org role")} col="role" ctrl={ctrl} />
        <SortHeader label={t("userManagement.joined", "Joined")} col="joined" ctrl={ctrl} />
        <span />
      </div>

      {/* Rows */}
      {visible.length === 0 ? (
        <MembersEmptyState ctrl={ctrl} onInviteClick={onInviteClick} />
      ) : (
        visible.map((m, i) => (
          <MemberRow
            key={m.id}
            member={m}
            index={i}
            ctrl={ctrl}
            isCurrentUser={m.id === currentUserId}
            selected={selectedIds.has(m.id)}
            onSettings={() => onMemberSettings(m)}
            onRemove={() => askRemove({ ids: [m.id], name: fullName(m) })}
          />
        ))
      )}

      <BulkBar
        count={selectedIds.size}
        keys={[...selectedIds]}
        onClear={ctrl.clearSelection}
        actions={[
          {
            label: t("userManagement.changeRole", "Change role"),
            icon: <Lucide.UserCog className="size-4" strokeWidth={2} aria-hidden />,
            menuLabel: t("userManagement.setRoleTo"),
            options: ASSIGNABLE_ROLES.map((role) => ({ value: role, label: <RoleBadge role={role} /> })),
            onSelect: (ids, role) => void bulkSetRole(ids, role as Role),
          },
          {
            label: t("userManagement.deactivate", "Deactivate"),
            icon: <Lucide.UserMinus className="size-4" strokeWidth={2} aria-hidden />,
            onAction: (ids) => void bulkDeactivate(ids),
          },
          {
            label: t("userManagement.remove", "Remove"),
            icon: <Lucide.Trash2 className="size-4" strokeWidth={2} aria-hidden />,
            destructive: true,
            onAction: (ids) => {
              const only = ids.length === 1 ? ctrl.members.find((m) => m.id === ids[0]) : undefined;
              askRemove({ ids, name: only ? fullName(only) : "" });
            },
          },
        ]}
      />

      <ConfirmDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        onConfirm={confirmRemove}
        tone="destructive"
        icon={Lucide.UserMinus}
        size="sm"
        title={plural ? t("userManagement.removePeople") : t("userManagement.removePerson", "Remove person")}
        description={
          plural
            ? t("userManagement.removePeopleDesc", { count: removeTarget?.ids.length ?? 0 })
            : t("userManagement.removePersonDesc", { name: removeTarget?.name ?? "" })
        }
        confirmLabel={t("userManagement.remove", "Remove")}
      />
    </div>
  );
}

function SortHeader({ label, col, ctrl }: { label: string; col: MemberSortKey; ctrl: UserManagementController }) {
  const active = ctrl.sortKey === col;
  return (
    <button
      type="button"
      onClick={() => ctrl.toggleSort(col)}
      className="group flex items-center gap-[5px] text-caption font-medium uppercase text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
    >
      {label}
      {active ? (
        <Lucide.ArrowUp
          className={`size-[13px] text-[var(--text-primary)] transition-transform duration-fast ease-out ${
            ctrl.sortDir === "desc" ? "-scale-y-100" : ""
          }`}
          strokeWidth={2.4}
          aria-hidden
        />
      ) : (
        <Lucide.ChevronsUpDown className="size-[13px] opacity-0 transition-opacity duration-fast ease-out group-hover:opacity-60" strokeWidth={2} aria-hidden />
      )}
    </button>
  );
}

function MemberRow({
  member,
  index,
  ctrl,
  isCurrentUser,
  selected,
  onSettings,
  onRemove,
}: {
  member: Member;
  index: number;
  ctrl: UserManagementController;
  isCurrentUser: boolean;
  selected: boolean;
  onSettings: () => void;
  onRemove: () => void;
}) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const locked = isProtected(member);
  const deactivated = member.status === "deactivated";
  const name = fullName(member);

  const changeRole = async (role: Role) => {
    if (member.role === role) return;
    const err = await ctrl.setRole(member.id, role);
    if (err) toast.error(err);
    else toast(t("userManagement.isNowRole", { name, role: t(ROLE_LABEL_KEY[role]) }));
  };

  return (
    <div
      className={`${GRID} um-reveal border-b border-solid border-border-subtle py-[10px] transition-colors duration-fast ease-out last-of-type:border-b-0 ${
        selected ? "bg-[var(--bg-secondary)]" : "hover:bg-[var(--bg-tertiary)]"
      }`}
      style={{ animationDelay: `${Math.min(index, 12) * 20}ms` }}
    >
      {/* select */}
      <div className="flex items-center">
        <Checkbox
          checked={selected}
          onChange={() => ctrl.toggleSelect(member.id)}
          ariaLabel={t("userManagement.selectPerson", { name })}
          disabled={locked}
        />
      </div>

      {/* name */}
      <div className="flex min-w-0 items-center gap-[12px]">
        <Avatar name={name || member.email} initials={initials(member)} size="md" className={deactivated ? "opacity-55" : undefined} />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-[6px]">
            <button
              type="button"
              onClick={onSettings}
              className={`min-w-0 truncate rounded-[4px] text-left text-body font-medium transition-colors duration-fast ease-out hover:underline focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                deactivated ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]"
              }`}
            >
              {name}
            </button>
            {isCurrentUser && <span className="shrink-0 text-small font-medium text-[var(--text-muted)]">{t("userManagement.you", "You")}</span>}
            {member.status !== "active" && (
              <span className="shrink-0">
                <StatusBadge status={member.status} />
              </span>
            )}
          </div>
          <p className="truncate text-small text-[var(--text-muted)]">{member.email}</p>
        </div>
      </div>

      {/* role */}
      <div className="min-w-0">
        {locked ? (
          <Tooltip label={t("userManagement.ownerRoleProtected", "The owner role is protected")}>
            <span className="inline-flex items-center gap-[6px]">
              <RoleBadge role={member.role} />
              <Lucide.Lock className="size-[12px] text-[var(--text-disabled)]" strokeWidth={2} aria-hidden />
            </span>
          </Tooltip>
        ) : (
          <Menu>
            <MenuTrigger
              aria-label={t("userManagement.changeRoleFor", { name })}
              className="rounded-md transition-opacity duration-fast ease-out hover:opacity-80 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            >
              <RoleBadge role={member.role} withChevron />
            </MenuTrigger>
            <MenuContent align="start" className="min-w-0">
              <MenuLabel>{t("userManagement.changeRole", "Change role")}</MenuLabel>
              <MenuRadioGroup value={member.role} onValueChange={(role) => void changeRole(role as Role)}>
                {ASSIGNABLE_ROLES.map((role) => (
                  // No truncate: its overflow clip cuts off the badge's shadow outline.
                  <MenuRadioItem key={role} value={role} truncate={false}>
                    <RoleBadge role={role} />
                  </MenuRadioItem>
                ))}
              </MenuRadioGroup>
            </MenuContent>
          </Menu>
        )}
      </div>

      {/* joined */}
      <Tooltip label={formatEditedDate(member.joinedAt, timeZone)}>
        <span className="truncate text-small text-[var(--text-secondary)]">
          {formatEditedDate(member.joinedAt, timeZone)}
        </span>
      </Tooltip>

      {/* actions */}
      <div className="flex items-center justify-end">
        <Menu>
          <MenuTrigger
            aria-label={t("userManagement.actionsFor", { name })}
            className="flex size-[30px] items-center justify-center rounded-[8px] text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] data-[state=open]:bg-[var(--bg-tertiary)] data-[state=open]:text-[var(--text-primary)]"
          >
            <Lucide.MoreHorizontal className="size-[18px]" strokeWidth={2} aria-hidden />
          </MenuTrigger>
          <MenuContent align="end">
            <MenuItem icon={<Lucide.Settings2 aria-hidden />} onSelect={onSettings}>
              {t("userManagement.memberSettings", "Member settings")}
            </MenuItem>
            {!locked && (
              <>
                <MenuSeparator />
                {deactivated ? (
                  <MenuItem
                    icon={<Lucide.UserCheck aria-hidden />}
                    onSelect={async () => {
                      const err = await ctrl.reactivate(member.id);
                      if (err) toast.error(err);
                      else toast.success(t("userManagement.reactivated", { name }));
                    }}
                  >
                    {t("userManagement.reactivate", "Reactivate")}
                  </MenuItem>
                ) : (
                  <MenuItem
                    icon={<Lucide.UserMinus aria-hidden />}
                    onSelect={async () => {
                      const err = await ctrl.deactivate(member.id);
                      if (err) toast.error(err);
                      else toast(t("userManagement.deactivated", { name }));
                    }}
                  >
                    {t("userManagement.deactivate", "Deactivate")}
                  </MenuItem>
                )}
                <MenuItem icon={<Lucide.Trash2 aria-hidden />} destructive onSelect={onRemove}>
                  {t("userManagement.removeFromOrg", "Remove from organization")}
                </MenuItem>
              </>
            )}
          </MenuContent>
        </Menu>
      </div>
    </div>
  );
}

function MembersEmptyState({ ctrl, onInviteClick }: { ctrl: UserManagementController; onInviteClick: () => void }) {
  const { t } = useTranslation("common");
  const filtered =
    ctrl.search.trim() !== "" || ctrl.roleFilter !== "all" || ctrl.statusFilter !== "all" || ctrl.teamFilter !== "all";
  return (
    <EmptyState
      role={filtered ? "status" : undefined}
      icon={<Lucide.SearchX strokeWidth={1.8} />}
      title={filtered ? t("userManagement.noMatchFilters", "No people match your filters") : t("userManagement.noPeopleYet", "No people yet")}
      description={
        filtered
          ? t("userManagement.tryAdjustingFilters", "Try adjusting your search or clearing the active filters.")
          : t("userManagement.inviteToGetStarted", "Invite teammates to get started.")
      }
      actions={
        filtered ? (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Lucide.X className="size-4" strokeWidth={2} aria-hidden />}
            onClick={() => {
              ctrl.setSearch("");
              ctrl.setRoleFilter("all");
              ctrl.setStatusFilter("all");
              ctrl.setTeamFilter("all");
            }}
          >
            {t("userManagement.clearFilters", "Clear filters")}
          </Button>
        ) : (
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Lucide.UserPlus className="size-4" strokeWidth={2} aria-hidden />}
            onClick={onInviteClick}
          >
            {t("userManagement.invitePeople", "Invite people")}
          </Button>
        )
      }
    />
  );
}
