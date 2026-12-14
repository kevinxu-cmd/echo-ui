import { fallbackTranslate, type OverviewTranslate } from "./audit-logs-format";
import { echoStateLabel, type EchoState } from "./echo-fsm-colors";


export function mergeRoundSummaries<T extends { round: number }>(
  existing: readonly T[],
  incoming: readonly T[],
): T[] {
  const byRound = new Map<number, T>();
  for (const round of existing) byRound.set(round.round, round);
  for (const round of incoming) byRound.set(round.round, round);
  return [...byRound.values()].sort((a, b) => a.round - b.round);
}

export function averageOrNull(
  average: number | null | undefined,
  sampleCount: number,
): number | null {
  if (average == null || sampleCount <= 0) return null;
  return Number.isFinite(average) ? average : null;
}

export function clampLimitParam(raw: string | null, max: number): number | undefined {
  if (raw == null || raw.trim() === "") return undefined;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return undefined;
  return Math.min(Math.max(Math.floor(parsed), 1), max);
}

export function parseRoundIndexParam(raw: string | undefined): number | null {
  if (raw == null || !/^\d+$/.test(raw)) return null;
  const index = Number(raw);
  return Number.isSafeInteger(index) ? index : null;
}

export function formatRoundTime(iso: string | null | undefined, timeZone: string): string | null {
  if (!iso) return null;
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone,
  });
}

type RoundSummaryLike = {
  round: number;
  userContent?: string;
  scoringPending?: boolean;
  state?: EchoState;
  alignmentScore?: number;
  latencyMs?: number;
};

export function promptPreview(round: Pick<RoundSummaryLike, "userContent">): string {
  return round.userContent?.trim() || "-";
}

export function promptSnippet(text: string, maxChars = 90): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= maxChars) return collapsed;
  return `${collapsed.slice(0, maxChars - 1).trimEnd()}…`;
}

type RoundTooltip = {
  title: string;
  prompt: string;
  pending: boolean;
  rows: { label: string; value: string }[];
};

export function roundTooltip(
  round: RoundSummaryLike,
  t: OverviewTranslate = fallbackTranslate,
): RoundTooltip {
  const pending = Boolean(round.scoringPending);
  return {
    title: t("logs.roundNum", "Round {{num}}", { num: round.round + 1 }),
    prompt: promptSnippet(promptPreview(round)),
    pending,
    rows: [
      {
        label: t("logs.alignmentScore", "Alignment score"),
        value:
          !pending && typeof round.alignmentScore === "number"
            ? round.alignmentScore.toFixed(1)
            : "-",
      },
      {
        label: t("logs.state", "State"),
        value: pending
          ? t("logs.scoringPending", "Scoring pending")
          : round.state != null
            ? t(`echo.${round.state}`, echoStateLabel(round.state))
            : "-",
      },
      {
        label: t("logs.latency", "Latency"),
        value:
          typeof round.latencyMs === "number"
            ? `${Math.round(round.latencyMs).toLocaleString("en-US")}ms`
            : "-",
      },
    ],
  };
}
