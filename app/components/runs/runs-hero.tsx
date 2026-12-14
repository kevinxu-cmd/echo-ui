import { useTranslation } from "react-i18next";

import { LogomarkEchoStatic } from "~/components/ui/atoms/logomark-echo";

export function RunsHero() {
  const { t } = useTranslation("common");
  return (
    <div className="flex items-center justify-center gap-4 py-8 opacity-40">
      <LogomarkEchoStatic height={56} aria-label="Echo" className="shrink-0" />
      <h2 className="min-w-0 pt-1 font-heading text-h4 text-[var(--text-primary)]">
        {t("runs.heroTitle", "Run any workflow")}
      </h2>
    </div>
  );
}

export const RUNS_HERO_TOP = "pt-[118px]";

export const RUNS_HERO_COLUMN = "w-full max-w-[764px]";
