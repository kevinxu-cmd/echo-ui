/**
 * Eval mode placeholder - the evaluator backend (Outcome, Contract, Trigger,
 * Checkpoint) is still being built, so v1 ships the shell only. Mirrors the
 * canvas slot's flex sizing exactly so mode switches never shift the layout.
 */
import { useTranslation } from "react-i18next";

export function WorkflowEvalMode() {
  const { t } = useTranslation("common");
  return (
    <section
      aria-label={t("workflow.evaluationResults", "Evaluation results")}
      className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch overflow-hidden rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-[8px]"
    >
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[var(--border-default)] px-6 text-center">
        <p className="text-[13px] font-medium text-[var(--text-primary)]">{t("workflow.noEvaluationsYet", "No evaluations yet")}</p>
        <p className="text-[12px] leading-snug text-[var(--text-muted)]">
          {t("workflow.evaluatorsComingSoon", "Four evaluators are coming: Outcome, Contract, Trigger, Checkpoint.")}
        </p>
      </div>
    </section>
  );
}
