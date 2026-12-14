import { useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import type { UserManagementController } from "./use-user-management";
import { toast } from "~/components/ui/organisms/toaster";
import type { RoleFilter, StatusFilter } from "./selectors";
import { ROLE_LABEL_KEY, STATUS_LABEL_KEY } from "./helpers";
import { StatCards } from "./stat-cards";
import { MembersTable } from "./members-table";
import { InviteDialog } from "./invite-dialog";
import { MemberSettingsDialog } from "./member-settings-dialog";
import { Button } from "~/components/ui/atoms/button";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";

const ROLE_FILTERS = ["admin", "member"] as const;
const STATUS_FILTERS = ["active", "invited", "deactivated"] as const;

export function MembersSettingsPanel({
  ctrl,
}: {
  ctrl: UserManagementController;
}) {
  const { t } = useTranslation("common");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [settingsMemberId, setSettingsMemberId] = useState<string | null>(null);
  const settingsMember = settingsMemberId
    ? ctrl.members.find((m) => m.id === settingsMemberId) ?? null
    : null;

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="flex items-start justify-between gap-[16px]">
        <p className="min-w-0 max-w-[520px] text-small text-[var(--text-secondary)]">
          {t("userManagement.membersDescription", "Manage who belongs to your organization, set their roles, and organize people into teams.")}
        </p>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Lucide.UserPlus className="size-4" strokeWidth={2} aria-hidden />}
          onClick={() => setInviteOpen(true)}
        >
          {t("userManagement.invitePeople", "Invite people")}
        </Button>
      </div>

      <StatCards stats={ctrl.stats} />

      <div className="flex flex-wrap items-center gap-[8px]">
        <SearchInput
          size="lg"
          className="min-w-0 flex-1"
          value={ctrl.search}
          onValueChange={ctrl.setSearch}
          placeholder={t("userManagement.searchByNameOrEmail", "Search by name or email")}
          aria-label={t("userManagement.searchMembers", "Search members")}
        />
        <Select value={ctrl.roleFilter} onValueChange={(value) => ctrl.setRoleFilter(value as RoleFilter)}>
          <SelectTrigger aria-label={t("userManagement.filterByRole")} className="w-[124px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("userManagement.allRoles", "All roles")}</SelectItem>
            {ROLE_FILTERS.map((role) => (
              <SelectItem key={role} value={role}>
                {t(ROLE_LABEL_KEY[role])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={ctrl.statusFilter} onValueChange={(value) => ctrl.setStatusFilter(value as StatusFilter)}>
          <SelectTrigger aria-label={t("userManagement.filterByStatus")} className="w-[140px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("userManagement.allStatuses", "All statuses")}</SelectItem>
            {STATUS_FILTERS.map((status) => (
              <SelectItem key={status} value={status}>
                {t(STATUS_LABEL_KEY[status])}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* No current-user id source until the backend lands; the "you" marker stays
          inactive while the list is empty. */}
      <MembersTable
        ctrl={ctrl}
        currentUserId={null}
        onInviteClick={() => setInviteOpen(true)}
        onMemberSettings={(m) => setSettingsMemberId(m.id)}
      />

      <InviteDialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        teams={ctrl.teams}
        onInvite={ctrl.inviteMembers}
        onResult={(added, error) => {
          if (error) {
            toast.error(error);
          } else if (added === 0) {
            toast(t("userManagement.noUsersAdded"));
          } else {
            toast.success(t("userManagement.usersAdded", { count: added }));
          }
        }}
      />

      <MemberSettingsDialog member={settingsMember} ctrl={ctrl} onClose={() => setSettingsMemberId(null)} />
    </div>
  );
}
