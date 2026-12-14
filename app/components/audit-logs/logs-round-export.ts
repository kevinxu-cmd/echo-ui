import type { LogRoundDetail, LogRoundSummary } from "~/lib/audit-logs.types";
import { csvCell } from "~/utils/csv";

export function splitTopicStreak(
  streak: number | undefined | null,
): { onTopic: number; offTopic: number } | null {
  if (streak == null || !Number.isFinite(Number(streak))) return null;
  const n = Number(streak);
  if (n > 0) return { onTopic: n, offTopic: 0 };
  if (n < 0) return { onTopic: 0, offTopic: Math.abs(n) };
  return { onTopic: 0, offTopic: 0 };
}

export const ROUND_CSV_HEADERS = [
  "round",
  "alignmentScore",
  "state",
  "latencyMs",
  "inputTokens",
  "completionTokens",
  "onTopicStreak",
  "offTopicStreak",
] as const;

function csvNumber(value: number | undefined | null): string {
  return typeof value === "number" && Number.isFinite(value)
    ? String(value)
    : "";
}

export function buildRoundCsv(round: LogRoundDetail): string {
  const streaks = splitTopicStreak(round.topicStreak);
  const row = [
    String(round.round + 1),
    csvNumber(round.alignmentScore),
    csvCell(round.state),
    csvNumber(round.latencyMs),
    csvNumber(round.inputTokens),
    csvNumber(round.completionTokens),
    csvNumber(streaks?.onTopic),
    csvNumber(streaks?.offTopic),
  ];
  return `${ROUND_CSV_HEADERS.join(",")}\n${row.join(",")}`;
}

const ROUNDS_CSV_HEADERS = ["round", "state", "alignmentScore", "latencyMs", "userPrompt", "assistantReply"] as const;

export function buildRoundsCsv(rounds: readonly LogRoundSummary[]): string {
  const rows = [...rounds]
    .sort((a, b) => a.round - b.round)
    .map((round) =>
      [
        String(round.round + 1),
        csvCell(round.state ?? (round.scoringPending ? "pending" : null)),
        csvNumber(round.alignmentScore),
        csvNumber(round.latencyMs),
        csvCell(round.userContent),
        csvCell(round.assistantReply),
      ].join(","),
    );
  return [ROUNDS_CSV_HEADERS.join(","), ...rows].join("\n");
}
