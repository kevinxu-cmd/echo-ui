import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useElementWidth } from "~/lib/use-element-width";
import type { LogRoundSummary } from "~/lib/audit-logs.types";
import { ECHO_STATE_COLORS, echoStateLabel } from "~/utils/echo-fsm-colors";
import {
  alignmentScoreValue,
  computeLogsChartLayout,
  showXLabel,
  xLabelStep,
  type ChartScaleDims,
} from "~/utils/audit-logs-chart-scale";
import { roundTooltip } from "~/utils/audit-logs-view";

const CHART_PAD = { l: 48, r: 48, t: 16, b: 44 };
const CHART_FALLBACK_W = 1200;
const CHART_DEFAULT_H = 260;

export const LOGS_PREVIEW_CHART_H = 164;

const AXIS_TEXT = "var(--text-muted)";
const SCORE_LINE = "var(--text-secondary)";

const SERIES_LABEL_ALIGNMENT_KEY = "logs.alignmentScore";

const GRIDLINE_TICKS = [25, 50, 75] as const;
const STATE_STRIP_OFFSET = 6;
const STATE_STRIP_HEIGHT = 5;

const STATE_LEGEND_KEYS = [
  { state: "stable", key: "logs.stateStable" },
  { state: "mildDrift", key: "logs.stateMildDrift" },
  { state: "moderateDrift", key: "logs.stateModerateDrift" },
  { state: "severeDrift", key: "logs.stateSevereDrift" },
  { state: "assistantRefusal", key: "logs.stateAssistantRefusal" },
] as const;

export function LogsChartStateLegend() {
  const { t } = useTranslation("common");
  return (
    <div
      className="flex flex-wrap items-center justify-center gap-3"
      aria-label={t("logs.stateLegend")}
    >
      <span className="shrink-0 whitespace-nowrap text-[11px] font-medium leading-[1.25] text-[var(--text-muted)]">
        {t("logs.stateLabel")}
      </span>
      {STATE_LEGEND_KEYS.map(({ state, key }) => (
        <div
          key={state}
          className="flex h-[15px] items-center gap-1"
          aria-label={t("logs.roundState", { state: t(key) })}
        >
          <span
            className="size-2 shrink-0 rounded-full opacity-60"
            style={{ backgroundColor: ECHO_STATE_COLORS[state] }}
            aria-hidden
          />
          <span
            className="whitespace-nowrap text-[11px] leading-[15px] text-[var(--text-secondary)]"
          >
            {t(key)}
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Legend for the chart series: a line key beside the Alignment score label. It
 * is drawn as a line, not a pill, so it cannot be misread as a status badge.
 */
export function LogsChartSeriesLegend() {
  const { t } = useTranslation("common");
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1" aria-label={t("logs.chartSeries")}>
      <span className="flex items-center gap-1.5">
        <span className="h-[2px] w-4 shrink-0 rounded-full bg-[var(--text-secondary)]" aria-hidden />
        <span className="whitespace-nowrap text-[11px] font-medium leading-4 text-[var(--text-secondary)]">
          {t(SERIES_LABEL_ALIGNMENT_KEY)}
        </span>
      </span>
    </div>
  );
}

function dotAriaLabel(round: LogRoundSummary, t: (key: string, opts?: Record<string, unknown>) => string): string {
  if (round.scoringPending || (round.alignmentScore == null && round.state == null)) {
    return t("logs.roundScoringPending", { num: round.round + 1 });
  }
  const parts = [t("logs.roundNum", { num: round.round + 1 })];
  if (typeof round.alignmentScore === "number")
    parts.push(`${t("logs.alignmentScore")} ${round.alignmentScore.toFixed(1)}`);
  if (round.state != null)
    parts.push(t(`echo.${round.state}`, { defaultValue: echoStateLabel(round.state) }));
  return parts.join(", ");
}

/**
 * The alignment chart for one chat session: the alignment score of each round
 * as a line, with a dot per round in the color of that round's state and a
 * strip of the same colors along the x axis.
 *
 * Hovering anywhere in a round's column, or focusing its dot, draws a
 * crosshair and a tooltip with the round's prompt, alignment score, state, and
 * latency. With `onSelectRound`, clicking a round (or pressing Enter or Space
 * on its dot) opens it, and `selectedRound` keeps the open round's dot ringed.
 * `highlightedRound` and `onHighlightRound` share the hover with another view
 * of the same rounds, such as the rounds table. A round that is still being
 * scored shows as a hollow dot on the baseline.
 */
export function LogsChart({
  rounds,
  height = CHART_DEFAULT_H,
  selectedRound = null,
  onSelectRound,
  highlightedRound = null,
  onHighlightRound,
}: {
  /** The session's rounds, in order. */
  rounds: LogRoundSummary[];
  /** The chart's height in CSS pixels. */
  height?: number;
  /** The number (`round.round`) of the round that is open, if any. */
  selectedRound?: number | null;
  /** Called with a round's number when the reader opens it. Without it, the chart is display only. */
  onSelectRound?: (round: number) => void;
  /** A round hovered in another view, such as a rounds-table row. It highlights the round without a tooltip. */
  highlightedRound?: number | null;
  /** Fired as the pointer or focus moves across rounds, so another view can highlight the same round. */
  onHighlightRound?: (round: number | null) => void;
}) {
  const { t } = useTranslation("common");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const width = useElementWidth(containerRef, CHART_FALLBACK_W);
  const dims: ChartScaleDims = useMemo(
    () => ({
      left: CHART_PAD.l,
      top: CHART_PAD.t,
      innerWidth: Math.max(0, width - CHART_PAD.l - CHART_PAD.r),
      innerHeight: Math.max(0, height - CHART_PAD.t - CHART_PAD.b),
    }),
    [width, height],
  );
  const innerW = dims.innerWidth;
  const innerH = dims.innerHeight;
  const baselineY = CHART_PAD.t + innerH;

  const [tooltipRound, setTooltipRound] = useState<number | null>(null);

  const layout = useMemo(() => computeLogsChartLayout(rounds, dims), [rounds, dims]);
  const scoreYByIndex = useMemo(
    () => new Map(layout.points.map((p) => [p.index, p.y])),
    [layout],
  );

  const n = rounds.length;
  const interactive = onSelectRound != null;
  const allPending = n > 0 && layout.points.length === 0;

  const setHover = (round: number | null) => {
    setTooltipRound(round);
    onHighlightRound?.(round);
  };

  const activeRound = tooltipRound ?? highlightedRound;
  const activeIndex =
    activeRound == null ? -1 : rounds.findIndex((r) => r.round === activeRound);

  const tooltipIndex =
    tooltipRound == null ? -1 : rounds.findIndex((r) => r.round === tooltipRound);
  const tooltip = tooltipIndex >= 0 ? roundTooltip(rounds[tooltipIndex]!, t) : null;
  const tooltipX = tooltipIndex >= 0 ? layout.centers[tooltipIndex]! : 0;
  const tooltipAnchorY =
    tooltipIndex >= 0 ? (scoreYByIndex.get(tooltipIndex) ?? CHART_PAD.t + 24) : 0;

  return (
    <div ref={containerRef} className="relative min-w-0">
      <svg
        className="block w-full max-w-full"
        viewBox={`0 0 ${width} ${height}`}
        style={{ height }}
        preserveAspectRatio="none"
        role="group"
        aria-label={t("logs.chartAriaLabel")}
        onMouseLeave={() => setHover(null)}
      >
        {GRIDLINE_TICKS.map((tick) => {
          const y = CHART_PAD.t + (1 - tick / 100) * innerH;
          return (
            <line
              key={tick}
              x1={CHART_PAD.l}
              x2={CHART_PAD.l + innerW}
              y1={y}
              y2={y}
              stroke="var(--border-subtle)"
              strokeWidth={1}
            />
          );
        })}

        <line
          x1={CHART_PAD.l}
          x2={CHART_PAD.l + innerW}
          y1={baselineY}
          y2={baselineY}
          stroke="var(--border-subtle)"
          strokeWidth={1}
        />
        {[100, 50, 0].map((tick) => (
          <text
            key={tick}
            x={CHART_PAD.l - 12}
            y={CHART_PAD.t + (1 - tick / 100) * innerH + 4}
            textAnchor="end"
            fill={AXIS_TEXT}
            fontSize={12}
            className="tabular-nums"
          >
            {tick}
          </text>
        ))}

        {activeIndex >= 0 ? (
          <line
            x1={layout.centers[activeIndex]}
            x2={layout.centers[activeIndex]}
            y1={CHART_PAD.t}
            y2={baselineY}
            stroke="var(--text-disabled)"
            strokeOpacity={0.6}
            strokeWidth={1}
            aria-hidden
          />
        ) : null}

        {layout.linePaths.map((d, i) => (
          <path
            key={`score-${i}`}
            d={d}
            fill="none"
            stroke={SCORE_LINE}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}

        {rounds.map((round, i) => {
          const scored = alignmentScoreValue(round) != null;
          const y = scoreYByIndex.get(i) ?? baselineY;
          const color =
            scored && round.state != null
              ? ECHO_STATE_COLORS[round.state]
              : "var(--text-disabled)";
          const selected = selectedRound === round.round;
          const active = activeRound === round.round;
          const r = selected ? 6 : active ? 5.5 : 4.5;
          return (
            <g key={round.round}>
              {selected ? (
                <circle
                  cx={layout.centers[i]}
                  cy={y}
                  r={10}
                  fill="none"
                  stroke={color}
                  strokeOpacity={0.35}
                  strokeWidth={2}
                  aria-hidden
                />
              ) : null}
              <circle
                cx={layout.centers[i]}
                cy={y}
                r={scored ? r : 4}
                fill={scored ? color : "var(--bg-primary)"}
                stroke={scored ? "var(--bg-primary)" : "var(--text-disabled)"}
                strokeWidth={scored ? 2 : 1.5}
                className={interactive ? "cursor-pointer focus-visible:outline-none" : undefined}
                tabIndex={interactive ? 0 : undefined}
                role={interactive ? "button" : undefined}
                aria-label={dotAriaLabel(round, t)}
                onFocus={() => setHover(round.round)}
                onBlur={() => setHover(null)}
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectRound(round.round);
                        }
                      }
                    : undefined
                }
              />
            </g>
          );
        })}

        {rounds.map((round, i) => {
          const scored = alignmentScoreValue(round) != null && round.state != null;
          const gap = Math.min(2, layout.bandWidth * 0.25);
          return (
            <rect
              key={`strip-${round.round}`}
              x={CHART_PAD.l + i * layout.bandWidth + gap / 2}
              y={baselineY + STATE_STRIP_OFFSET}
              width={Math.max(0, layout.bandWidth - gap)}
              height={STATE_STRIP_HEIGHT}
              rx={1.5}
              fill={scored ? ECHO_STATE_COLORS[round.state!] : "var(--text-disabled)"}
              opacity={scored ? 1 : 0.25}
              aria-hidden
            />
          );
        })}

        {allPending ? (
          <text
            x={CHART_PAD.l + innerW / 2}
            y={CHART_PAD.t + innerH / 2}
            textAnchor="middle"
            fontSize={14}
            fill={AXIS_TEXT}
          >
            {t("logs.scoresPending")}
          </text>
        ) : null}

        {rounds.map((r, i) => {
          if (!showXLabel(i, n, xLabelStep(layout.bandWidth))) return null;
          return (
            <text
              key={`x-${r.round}`}
              x={layout.centers[i]}
              y={height - 12}
              textAnchor="middle"
              fontSize={12}
              fill={AXIS_TEXT}
              className="tabular-nums"
            >
              {`#${r.round + 1}`}
            </text>
          );
        })}

        {rounds.map((round, i) => (
          <rect
            key={`hit-${round.round}`}
            x={CHART_PAD.l + i * layout.bandWidth}
            y={CHART_PAD.t}
            width={Math.max(0, layout.bandWidth)}
            height={innerH}
            fill="transparent"
            className={interactive ? "cursor-pointer" : undefined}
            onMouseEnter={() => setHover(round.round)}
            onClick={interactive ? () => onSelectRound(round.round) : undefined}
            aria-hidden
          />
        ))}
      </svg>

      {tooltip != null ? (
        <div
          className="pointer-events-none absolute z-10 w-max max-w-[280px] rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-3 py-2 shadow-elevation-1"
          style={{
            left: `${(tooltipX / width) * 100}%`,
            top: `${(tooltipAnchorY / height) * 100}%`,
            transform: `translate(${
              tooltipX > width * 0.72
                ? "calc(-100% + 16px)"
                : tooltipX < width * 0.28
                  ? "-16px"
                  : "-50%"
            }, ${tooltipAnchorY < height * 0.38 ? "14px" : "calc(-100% - 14px)"})`,
          }}
          aria-hidden
        >
          <p className="text-small font-semibold leading-4 text-[var(--text-primary)]">
            {tooltip.title}
          </p>
          <p className="mt-0.5 line-clamp-2 max-w-[248px] text-[11px] leading-4 text-[var(--text-muted)]">
            {tooltip.prompt}
          </p>
          <dl className="mt-1.5 flex flex-col gap-0.5">
            {tooltip.rows.map(({ label, value }) => (
              <div key={label} className="flex items-baseline justify-between gap-4">
                <dt className="text-[11px] leading-4 text-[var(--text-muted)]">{label}</dt>
                <dd className="text-small font-semibold leading-4 tabular-nums text-[var(--text-primary)]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}
    </div>
  );
}
