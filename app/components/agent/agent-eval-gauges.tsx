import { useTranslation } from "react-i18next";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export const AGENT_EVAL_METRIC_DEFS = [
  { labelKey: "agent.evalClarity", label: "Clarity & Structure", weight: "35%" },
  { labelKey: "agent.evalLinguistic", label: "Linguistic Quality", weight: "35%" },
  { labelKey: "agent.evalFairness", label: "Fairness", weight: "30%" },
] as const;

const GAUGE_TRACK_COLOR = "var(--border-subtle)";

export function agentEvalGaugeStrokeColor(value: number): string {
  if (value >= 80) return "var(--accent-green)";
  if (value >= 60) return "var(--accent-yellow)";
  return "var(--accent-red)";
}

export function evalScoreVariant(score: number): "green" | "yellow" | "red" {
  if (score >= 80) return "green";
  if (score >= 60) return "yellow";
  return "red";
}

export function AgentEvalHalfGauge({
  value,
  width = 64,
  height = 38,
}: {
  value: number;
  width?: number;
  height?: number;
}) {
  const stroke = width <= 50 ? 3.25 : 4;
  const cx = width / 2;
  const cy = height - 2;
  const r = Math.min(width / 2 - stroke - 2, height - stroke - 4);
  const pct = Math.max(0, Math.min(100, value)) / 100;
  const color = agentEvalGaugeStrokeColor(value);
  const d = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="mx-auto shrink-0"
      aria-hidden
    >
      {/* Track */}
      <path
        d={d}
        fill="none"
        stroke={GAUGE_TRACK_COLOR}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      {/* Fill arc */}
      <path
        d={d}
        pathLength={1}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={1}
        strokeDashoffset={1 - pct}
      />
    </svg>
  );
}

export function AgentEvalScoresCluster({
  scores,
  compact = false,
  className = "",
  labelledBy,
}: {
  scores: number[];
  compact?: boolean;
  className?: string;
  /** id of the visible heading that labels this group (preferred over generic aria-label). */
  labelledBy?: string;
}) {
  const { t } = useTranslation("common");
  const gw = compact ? 48 : 64;
  const gh = compact ? 34 : 38;
  const hWrap = compact ? "h-[38px]" : "h-[44px]";
  const numCls = compact
    ? "bottom-0 translate-y-0.5 text-small font-semibold"
    : "bottom-0 translate-y-0.5 text-body font-semibold";

  return (
    <div
      className={`${
        compact
          ? "flex min-w-0 flex-1 items-end justify-between gap-x-2 py-0.5 pl-2 sm:gap-x-4 md:gap-x-6"
          : "flex flex-wrap items-start justify-between gap-x-1.5 gap-y-2 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1.5 py-2.5"
      } ${className}`.trim()}
      role="group"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : t("agent.evalScoresLabel", "Agent eval scores, three dimensions")}
    >
      {AGENT_EVAL_METRIC_DEFS.map((d, i) => {
        const value = scores[i] ?? 0;
        const translatedLabel = t(d.labelKey, d.label);
        return (
          <div
            key={d.labelKey}
            className={
              compact
                ? "flex min-w-0 flex-1 flex-col items-center justify-end gap-1"
                : "flex min-w-[52px] max-w-[120px] flex-[1_1_calc(33.33%-5px)] flex-col items-center gap-0.5"
            }
          >
            <div className={`relative flex ${hWrap} w-full min-w-0 items-end justify-center`}>
              <AgentEvalHalfGauge value={value} width={gw} height={gh} />
              <span
                className={`pointer-events-none absolute left-1/2 -translate-x-1/2 leading-none text-[var(--text-primary)] ${numCls}`}
              >
                {value}
              </span>
            </div>
            {!compact ? (
              <>
                <p
                  className="text-center text-[8px] font-medium leading-[11px] text-[var(--text-disabled)]"
                >
                  {translatedLabel}
                </p>
                <p
                  className="text-[7px] leading-3 text-[var(--text-secondary)]"
                >
                  {d.weight}
                </p>
              </>
            ) : (
              <Tooltip label={translatedLabel}>
                <p
                  className="line-clamp-2 w-full max-w-[4.75rem] text-center text-[7px] font-medium leading-[10px] text-[var(--text-disabled)]"
                >
                  {translatedLabel}
                </p>
              </Tooltip>
            )}
          </div>
        );
      })}
    </div>
  );
}
