import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import {
  EmptyValue,
  MonoCell,
  ScoreCell,
  StatusCell,
  TextCell,
  type ColumnDef,
} from "~/components/ui/organisms/data-table";
import { EchoStatePill, echoStateChipColors } from "~/components/audit-logs/echo-state-pill";
import type { LogRoundSummary } from "~/lib/audit-logs.types";
import { cn } from "~/utils/cn";
import { defaultRoundsSortDir } from "~/utils/audit-logs-rounds-sort";
import { useTimeZone } from "~/hooks/use-time-zone";
import { formatRoundTime, promptPreview } from "~/utils/audit-logs-view";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const NUM_CLASS = "font-mono tracking-mono text-small font-medium leading-[18px] tabular-nums";

export const ROUNDS_ROW_MIN_WIDTH_CLASS = "min-w-[912px]";

function isPending(round: LogRoundSummary): boolean {
  return Boolean(round.scoringPending) || round.state == null;
}

function ScoringPendingPill() {
  const { t } = useTranslation("common");
  return <StatusCell label={t("logs.scoringPending", "Scoring pending")} role="status" dot={null} />;
}

export function useRoundColumns(): ColumnDef<LogRoundSummary>[] {
  const { t } = useTranslation("common");
  const timeZone = useTimeZone();
  return useMemo<ColumnDef<LogRoundSummary>[]>(
    () => [
      {
        key: "round",
        label: "#",
        width: "56px",
        firstDir: defaultRoundsSortDir("round"),
        cell: (r) => <MonoCell>#{r.round + 1}</MonoCell>,
      },
      {
        key: "prompt",
        label: t("logs.prompt", "Prompt"),
        width: "minmax(200px,2fr)",
        firstDir: defaultRoundsSortDir("prompt"),
        cell: (r) => {
          const prompt = promptPreview(r);
          return (
            <Tooltip label={prompt}>
              <span className="flex min-w-0 flex-col">
                <TextCell>{prompt}</TextCell>
              </span>
            </Tooltip>
          );
        },
      },
      {
        key: "state",
        label: t("logs.state", "State"),
        width: "128px",
        firstDir: defaultRoundsSortDir("state"),
        cell: (r) =>
          isPending(r) ? <ScoringPendingPill /> : <EchoStatePill state={r.state!} />,
      },
      {
        key: "alignmentScore",
        label: t("logs.alignmentScore", "Alignment score"),
        width: "112px",
        align: "end",
        firstDir: defaultRoundsSortDir("alignmentScore"),
        cell: (r) =>
          !isPending(r) && typeof r.alignmentScore === "number" && r.state != null ? (
            <ScoreCell value={r.alignmentScore} digits={1} colors={echoStateChipColors(r.state)} />
          ) : (
            <EmptyValue />
          ),
      },
      {
        key: "latencyMs",
        label: t("logs.latencyCol", "Latency"),
        width: "88px",
        align: "end",
        firstDir: defaultRoundsSortDir("latencyMs"),
        cell: (r) =>
          typeof r.latencyMs === "number" ? (
            <span className={cn(NUM_CLASS, "font-normal text-[var(--text-muted)]")}>
              {r.latencyMs.toLocaleString("en-US")}ms
            </span>
          ) : (
            <EmptyValue />
          ),
      },
      {
        key: "createdAt",
        label: t("logs.time", "Time"),
        width: "104px",
        align: "end",
        firstDir: defaultRoundsSortDir("createdAt"),
        cell: (r) => {
          const roundTime = formatRoundTime(r.createdAt, timeZone);
          if (roundTime == null || !r.createdAt) return <EmptyValue />;
          return (
            <time
              dateTime={r.createdAt}
              className={cn(NUM_CLASS, "whitespace-nowrap font-normal text-[var(--text-muted)]")}
            >
              {roundTime}
            </time>
          );
        },
      },
    ],
    [t, timeZone],
  );
}
