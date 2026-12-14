import { useTranslation } from "react-i18next";
import * as Lucide from "lucide-react";
import type { Stats } from "./selectors";

type CardDef = {
  key: string;
  label: string;
  icon: Lucide.LucideIcon;
  value: string;
  sub?: string;
};

export function StatCards({ stats }: { stats: Stats }) {
  const { t } = useTranslation("common");
  const cards: CardDef[] = [
    {
      key: "members",
      label: t("userManagement.members", "Members"),
      icon: Lucide.Users,
      // Everyone in the org but the deactivated: admins and pending invites are members too.
      value: `${stats.seatsUsed}`,
      sub: stats.invited > 0 ? t("userManagement.pendingInvites", { count: stats.invited }) : t("userManagement.allActive"),
    },
    {
      key: "teams",
      label: t("userManagement.teams", "Teams"),
      icon: Lucide.Boxes,
      value: `${stats.teams}`,
      sub: t("userManagement.teamsUnit", { count: stats.teams }),
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-[10px] sm:grid-cols-2">
      {cards.map((c, i) => {
        const Icon = c.icon;
        return (
          <div
            key={c.key}
            className="um-reveal flex flex-col justify-between gap-[14px] rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-secondary)] p-[16px] shadow-elevation-0"
            style={{ animationDelay: `${i * 55}ms` }}
          >
            <div className="flex items-center justify-between">
              <span className="text-small font-medium uppercase leading-[16px] text-[var(--text-secondary)]">
                {c.label}
              </span>
              {/* One surface step above the card, outlined one step further: the house contained-icon chip. */}
              <div className="flex size-[24px] shrink-0 items-center justify-center rounded-[9px] border-[1.4px] border-solid border-[var(--bg-elevated)] bg-[var(--bg-tertiary)] text-[var(--text-primary)]">
                <Icon className="size-[14px]" strokeWidth={2} aria-hidden />
              </div>
            </div>
            <div>
              <div className="flex items-baseline justify-between gap-[6px]">
                <span className="font-body text-[30px] font-semibold leading-[32px] text-[var(--text-primary)]">
                  {c.value}
                </span>
                {c.sub && (
                  <span className="text-small text-[var(--text-muted)]">{c.sub}</span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
