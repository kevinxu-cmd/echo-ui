import { useState } from "react";
import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import type { UserManagementController } from "./use-user-management";
import { toast } from "~/components/ui/organisms/toaster";
import { TeamsPanel } from "./teams-panel";
import { NewTeamDialog } from "./new-team-dialog";
import { Button } from "~/components/ui/atoms/button";

export function TeamsSettingsPanel({
  ctrl,
  onTeamsChanged,
}: {
  ctrl: UserManagementController;
  onTeamsChanged?: () => void;
}) {
  const { t } = useTranslation("common");
  const [newTeamOpen, setNewTeamOpen] = useState(false);

  return (
    <div className="flex flex-col gap-[16px]">
      <div className="flex items-start justify-between gap-[16px]">
        <p className="min-w-0 max-w-[520px] text-small text-[var(--text-secondary)]">
          {t("userManagement.teamsDescription", "Organize members into teams by function. Add or remove people on any team, or create a new one.")}
        </p>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Lucide.Plus className="size-4" strokeWidth={2} aria-hidden />}
          onClick={() => setNewTeamOpen(true)}
        >
          {t("userManagement.newTeam", "New team")}
        </Button>
      </div>

      <TeamsPanel ctrl={ctrl} onNewTeam={() => setNewTeamOpen(true)} />

      <NewTeamDialog
        open={newTeamOpen}
        onClose={() => setNewTeamOpen(false)}
        members={ctrl.members}
        onCreate={async (input) => {
          const res = await ctrl.createTeam(input);
          if (res.error) {
            toast.error(res.error);
          } else {
            toast.success(t("userManagement.teamCreated", { name: input.name }));
            onTeamsChanged?.();
          }
        }}
        onResult={() => {}}
      />
    </div>
  );
}
