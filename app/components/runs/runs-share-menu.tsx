import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Building2, Check, Globe, LinkIcon, Lock, PenLine, Share2, Users } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuSeparator,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import type { TeamOption } from "~/lib/agents.server";
import type { WorkflowVisibility } from "~/lib/workflows.mappers";

const TRIGGER_CLASS = "size-9 rounded-[12px]";

const TIER: Record<WorkflowVisibility, { label: string; body: string; icon: typeof Lock }> = {
  org_level: {
    label: "Organization",
    body: "Everyone in your org can run this workflow. Org admins can edit it.",
    icon: Building2,
  },
  team_level: {
    label: "Team",
    body: "The teams below can run this workflow. Their team admins can edit it.",
    icon: Users,
  },
  personal: {
    label: "Personal",
    body: "Only you can run this workflow.",
    icon: Lock,
  },
  community: {
    label: "Community",
    body: "Published to the marketplace. Anyone can find it and make their own copy.",
    icon: Globe,
  },
};

export type ShareableWorkflow = {
  id: string;
  name: string;
  visibility: WorkflowVisibility;
  teamIds: string[];
  canWrite: boolean;
  sourceDraftId: string | null;
};

export function RunsShareMenu({
  workflow,
  teams,
  onOpenEditor,
}: {
  workflow: ShareableWorkflow | null;
  teams: readonly TeamOption[];
  onOpenEditor: (draftId: string) => void;
}) {
  const { t } = useTranslation("common");
  const [copied, setCopied] = useState(false);

  if (workflow == null) {
    return (
      <Tooltip
        label={t("runs.sharePickFirst", "Pick a workflow to see who it is shared with")}
        side="bottom"
        align="end"
      >
        <span className="inline-flex">
          <Button
            variant="secondary"
            size="icon"
            className={TRIGGER_CLASS}
            aria-label={t("runs.shareWorkflow", "Share workflow")}
            disabled
          >
            <Share2 className="size-[18px]" size={18} strokeWidth={2} aria-hidden />
          </Button>
        </span>
      </Tooltip>
    );
  }

  const tier = TIER[workflow.visibility];
  const TierIcon = tier.icon;
  const scopedTeams = teams.filter((team) => workflow.teamIds.includes(team.teamId));

  function copyLink() {
    if (workflow == null) return;
    const href = new URL(
      `/workflow/${encodeURIComponent(workflow.id)}`,
      window.location.origin,
    ).toString();
    void navigator.clipboard?.writeText(href).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  }

  return (
    <Menu onOpenChange={(next) => next && setCopied(false)}>
      <Tooltip label={t("runs.shareWorkflow", "Share workflow")} side="bottom" align="end">
        <MenuTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            className={TRIGGER_CLASS}
            aria-label={t("runs.shareWorkflow", "Share workflow")}
          >
            <Share2 className="size-[18px]" size={18} strokeWidth={2} aria-hidden />
          </Button>
        </MenuTrigger>
      </Tooltip>

      <MenuContent align="end" sideOffset={4} className="w-[288px]">
        <MenuLabel>{t("runs.shareWho", "Who can see this workflow")}</MenuLabel>

        <div className="px-2.5 pb-1.5 pt-0.5">
          <p className="truncate text-body font-medium text-[var(--text-primary)]">
            {workflow.name}
          </p>
          <p className="flex items-center gap-1.5 pt-1 text-small text-[var(--text-primary)]">
            <TierIcon
              className="size-4 shrink-0 text-[var(--text-secondary)]"
              strokeWidth={2}
              aria-hidden
            />
            <span className="min-w-0 truncate">{tier.label}</span>
          </p>
          <p className="pt-1 text-small text-[var(--text-secondary)]">{tier.body}</p>
          {scopedTeams.length > 0 ? (
            <p className="pt-1 text-small text-[var(--text-secondary)]">
              {scopedTeams.map((team) => team.name).join(", ")}
            </p>
          ) : null}
        </div>

        <MenuSeparator />

        <MenuItem
          icon={copied ? <Check /> : <LinkIcon />}
          onSelect={(event) => {
            event.preventDefault();
            copyLink();
          }}
        >
          {copied
            ? t("runs.linkCopied", "Link copied")
            : t("runs.copyWorkflowLink", "Copy link to workflow")}
        </MenuItem>

        {workflow.canWrite && workflow.sourceDraftId != null ? (
          <MenuItem
            icon={<PenLine />}
            onSelect={() => onOpenEditor(workflow.sourceDraftId as string)}
          >
            {t("runs.changeScopeInEditor", "Change sharing in the editor")}
          </MenuItem>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
