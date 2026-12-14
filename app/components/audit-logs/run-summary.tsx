import type { ReactNode } from "react";
import { ChartGantt } from "lucide-react";
import { useTranslation } from "react-i18next";

import { RunStatusPill } from "~/components/runs/run-status-pill";
import { useTimeZone } from "~/hooks/use-time-zone";
import { formatCost, formatDurationMs, stepDisplayName, validDurationMs } from "~/lib/workflow-view";
import type { RunDetail } from "~/lib/workflows.mappers";
import { formatCompactTokens } from "~/utils/format";

export type RunSummaryFigures = {
  durationMs: number | null;
  stepCount: number;
  /** Null when no step reported token usage and the run carries no total; `split` needs the steps' own reports. */
  tokens: { total: number; split: { in: number; out: number } | null } | null;
  /** Null when the run cost nothing or reported no cost. */
  cost: number | null;
  slowest: { name: string; durationMs: number } | null;
  heaviest: { name: string; tokens: number } | null;
};

/** The run-level numbers shown above the step table, and the steps that stand out. */
export function summarizeRun(run: RunDetail, nodeNames?: Map<string, string>): RunSummaryFigures {
  const nameOf = (step: RunDetail["steps"][number]) => stepDisplayName(step, nodeNames?.get(step.nodeId));
  let tokensIn = 0;
  let tokensOut = 0;
  let reported = false;
  let stepCost = 0;
  let slowest: RunSummaryFigures["slowest"] = null;
  let heaviest: RunSummaryFigures["heaviest"] = null;

  for (const step of run.steps) {
    if (step.tokenUsage) {
      reported = true;
      tokensIn += step.tokenUsage.promptTokens;
      tokensOut += step.tokenUsage.completionTokens;
      const used = step.tokenUsage.promptTokens + step.tokenUsage.completionTokens;
      if (used > (heaviest?.tokens ?? 0)) heaviest = { name: nameOf(step), tokens: used };
    }
    stepCost += step.cost ?? 0;
    // A checkpoint's time is a person's, not the run's: it would win every time and say nothing.
    const ms = step.nodeType === "checkpoint" ? null : validDurationMs(step);
    if (ms != null && ms > (slowest?.durationMs ?? 0)) slowest = { name: nameOf(step), durationMs: ms };
  }

  const total = run.totalTokens ?? (reported ? tokensIn + tokensOut : null);
  const cost = run.totalCost ?? stepCost;
  return {
    durationMs: validDurationMs(run),
    stepCount: run.steps.length,
    tokens: total != null ? { total, split: reported ? { in: tokensIn, out: tokensOut } : null } : null,
    cost: cost > 0 ? cost : null,
    slowest,
    heaviest,
  };
}

const LABEL_CLASS = "text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]";

function Figure({ label, value, detail }: { label: string; value: string; detail?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
      <dt className={LABEL_CLASS}>{label}</dt>
      <dd className="m-0 flex min-w-0 items-baseline gap-2">
        <span className="min-w-0 truncate text-[18px] font-semibold leading-6 text-[var(--text-primary)]">
          {value}
        </span>
        {detail ? (
          <span className="shrink-0 whitespace-nowrap text-small tabular-nums text-[var(--text-muted)]">{detail}</span>
        ) : null}
      </dd>
    </div>
  );
}

/**
 * What sits above the run's step table: a title row saying which run this is and
 * how it ended, then the run's totals and the steps that took the most.
 */
export function RunSummary({ run, nodeNames }: { run: RunDetail; nodeNames?: Map<string, string> }) {
  const { t } = useTranslation("common");
  const timeZone = useTimeZone();
  const figures = summarizeRun(run, nodeNames);
  const startedAt = run.startedAt ?? run.createdAt;
  const started = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(startedAt));

  return (
    <div className="shrink-0 border-b border-solid border-[var(--border-subtle)]">
      <div className="flex min-w-0 items-center gap-2 border-b border-solid border-[var(--border-subtle)] px-4 py-2.5">
        <ChartGantt className="size-4 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
        <h2 className="m-0 shrink-0 text-body font-semibold text-[var(--text-primary)]">
          {t("logs.summary.title", "Run timeline")}
        </h2>
        <p className="m-0 min-w-0 truncate text-body text-[var(--text-muted)]">
          {t("logs.summary.started", "{{trigger}} · started {{when}}", { trigger: run.triggerType, when: started })}
        </p>
        <span className="ml-auto flex shrink-0 items-center">
          <RunStatusPill status={run.status} />
        </span>
      </div>
      <dl className="m-0 grid grid-cols-4 divide-x divide-solid divide-[var(--border-subtle)]">
        <Figure
          label={t("logs.summary.timeTaken", "Time taken")}
          value={formatDurationMs(figures.durationMs)}
          detail={t("logs.summary.steps", "{{count}} steps", { count: figures.stepCount })}
        />
        <Figure
          label={t("logs.summary.tokens", "Total tokens")}
          value={figures.tokens ? formatCompactTokens(figures.tokens.total) : "-"}
          detail={
            figures.tokens
              ? [
                  figures.tokens.split
                    ? t("logs.summary.tokensInOut", "{{in}} in · {{out}} out", {
                        in: formatCompactTokens(figures.tokens.split.in),
                        out: formatCompactTokens(figures.tokens.split.out),
                      })
                    : null,
                  figures.cost != null ? formatCost(figures.cost) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : undefined
          }
        />
        <Figure
          label={t("logs.summary.slowest", "Slowest step")}
          value={figures.slowest?.name ?? "-"}
          detail={figures.slowest ? formatDurationMs(figures.slowest.durationMs) : undefined}
        />
        <Figure
          label={t("logs.summary.mostTokens", "Most tokens")}
          value={figures.heaviest?.name ?? "-"}
          detail={figures.heaviest ? formatCompactTokens(figures.heaviest.tokens) : undefined}
        />
      </dl>
    </div>
  );
}
