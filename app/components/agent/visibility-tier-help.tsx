import { useTranslation } from "react-i18next";

type VisibilityTierHelpContentProps = {
  /** The heading above the tiers. It reads "Visibility tiers" unless you set it. */
  title?: string;
};

/**
 * Help text that explains who can use and edit an agent at each visibility
 * tier: Organization, Team, and Personal. It ends with a note that org admins
 * have full access to every agent, and opens from the help button beside the
 * Visibility field in an agent's settings.
 *
 * It brings no frame of its own, so place it inside a panel, such as a
 * `PopoverContent`.
 */
export function VisibilityTierHelpContent({ title }: VisibilityTierHelpContentProps) {
  const { t } = useTranslation("common");
  const heading = title ?? t("agent.visibilityTiers", "Visibility tiers");
  return (
    <>
      <p className="mb-1.5 font-medium text-[var(--text-primary)]">{heading}</p>
      <ul className="space-y-2">
        <li>
          <span className="font-medium text-[var(--text-primary)]">{t("agent.visibilityOrg", "Organization")}</span>: {t("agent.visibilityOrgDesc", "Everyone in your org can use this agent. Org admins can edit it.")}
        </li>
        <li>
          <span className="font-medium text-[var(--text-primary)]">{t("agent.visibilityTeam", "Team")}</span>: {t("agent.visibilityTeamDesc", "The teams you select can use this agent. Their team admins can edit it.")}
        </li>
        <li>
          <span className="font-medium text-[var(--text-primary)]">{t("agent.visibilityPersonal", "Personal")}</span>: {t("agent.visibilityPersonalDesc", "Your agent. Under the org it's just you. Scope it to one or more teams and those teams' admins can use and edit it too.")}
        </li>
      </ul>
      <p className="mt-2.5 border-t border-solid border-[var(--border-subtle)] pt-2">{t("visibility.adminNote", "Org admins have full access to every agent.")}</p>
    </>
  );
}
