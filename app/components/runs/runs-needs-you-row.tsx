import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Check, Timer } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { triggerLabel } from "~/components/workflow/workflow-card-logic";
import { runHref } from "~/lib/chat-routes";
import type { RunSummary } from "~/lib/workflows.mappers";
import { formatDurationMs, runNumberLabel } from "~/lib/workflow-view";

const RUNS_BTN_SM = "h-[26px] gap-1.5 rounded-[8px] px-2.5 text-small";

export function RunsNeedsYouRow({
  run,
  question,
  stepId,
  waitingSince,
  reviewFormat = null,
  nowMs,
  viewerId,
  busy,
  onDecide,
}: {
  run: RunSummary;
  question: string | null;
  stepId: string | null;
  waitingSince: number;
  /** "email" sends the creator to the run page's review instead of deciding here. */
  reviewFormat?: "email" | null;
  nowMs: number;
  viewerId: string;
  busy: boolean;
  onDecide: (runId: string, stepId: string, decision: "approved" | "rejected") => void;
}) {
  const { t } = useTranslation("common");
  const isCreator = run.createdBy === viewerId;
  const canDecide = isCreator && stepId != null;
  const review = canDecide && reviewFormat === "email";

  return (
    <div
      className="flex items-center gap-3 rounded-[10px] border border-solid px-[14px] py-3"
      style={{
        borderColor: "color-mix(in srgb, var(--accent-yellow) 35%, transparent)",
        backgroundColor: "var(--accent-yellow-tint)",
      }}
    >
      <span
        className="flex size-7 shrink-0 items-center justify-center rounded-[8px]"
        style={{ backgroundColor: "color-mix(in srgb, var(--accent-yellow) 22%, transparent)" }}
      >
        <Timer
          size={15}
          strokeWidth={2}
          style={{ color: "var(--accent-dark-yellow)" }}
          aria-hidden
        />
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 text-body font-medium text-[var(--text-primary)]">
            {run.workflowName ?? ""}
          </span>
          <span className="min-w-0 truncate text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
            {t("runs.waitingSub", "{{run}} · {{trigger}} · waiting {{duration}}", {
              run: runNumberLabel(run.runNumber),
              trigger: triggerLabel(run.triggerType),
              duration: formatDurationMs(Math.max(0, nowMs - waitingSince)),
            })}
          </span>
        </span>
        <span className="text-[13px] leading-[1.45] text-[var(--text-secondary)]">
          {question ?? t("runs.waitingForDecision", "Waiting for a decision")}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-1.5">
        {review ? (
          <Button asChild variant="primary" size="sm" className={RUNS_BTN_SM}>
            <Link to={runHref(run.id)}>{t("runs.review", "Review")}</Link>
          </Button>
        ) : canDecide ? (
          <>
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              className={RUNS_BTN_SM}
              leftIcon={<Check className="size-3" strokeWidth={2} aria-hidden />}
              onClick={() => onDecide(run.id, stepId, "approved")}
            >
              {t("runs.approve", "Approve")}
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={busy}
              className={RUNS_BTN_SM}
              onClick={() => onDecide(run.id, stepId, "rejected")}
            >
              {t("runs.reject", "Reject")}
            </Button>
          </>
        ) : null}
        {!isCreator ? (
          <span className="text-[11px] font-medium text-[var(--text-muted)]">
            {run.createdByName
              ? t("runs.waitingOn", "Waiting on {{name}}", { name: run.createdByName })
              : t("runs.waitingOnSomeone", "Waiting on someone else")}
          </span>
        ) : null}
        {/* Review already goes to the run page. */}
        {review ? null : (
          <Button asChild variant="outline" size="sm" className={RUNS_BTN_SM}>
            <Link to={runHref(run.id)}>{t("runs.openRun", "Open run")}</Link>
          </Button>
        )}
      </span>
    </div>
  );
}
