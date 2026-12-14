import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp } from "lucide-react";

import { useTimeZone } from "~/hooks/use-time-zone";
import type { StreamNote } from "~/hooks/use-run-tabs";
import { formatDurationMs, isTerminalRunStatus, runStatusChip, stepDisplayName } from "~/lib/workflow-view";
import type { RunDetail, RunStepAction, RunStepDetail, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { StepBar, StepCard, countByStep, stepCost } from "~/components/audit-logs/run-audit-table";
import { useElementWidth } from "~/lib/use-element-width";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { SegmentedControl } from "~/components/ui/molecules/segmented-control";
import { useStreamStickToBottom } from "~/utils/chat-stream";
import { cn } from "~/utils/cn";
import {
  buildConsoleLines,
  buildWaterfall,
  filterWaterfall,
  consoleNodeIds,
  filterConsoleLines,
  formatConsoleTime,
  type ConsoleLine,
  type ConsoleTab,
  type Waterfall,
} from "./run-console-logic";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const ERROR_TEXT = "var(--accent-dark-red, var(--accent-red))";
const WARN_TEXT = "var(--accent-dark-yellow)";
const GOVERNANCE_ACCENT = "var(--accent-dark-purple, var(--accent-purple))";

type ConsoleView = "console" | "timeline";

const KIND_GLYPHS: Record<ConsoleLine["kind"], string> = {
  step: "·",
  run: "»",
  governance: "⚑",
  // Tool calls share the Audit tab with governance but not its flag: the flag
  // means a person is answerable for the line, and a gear reads as the machine
  // acting on its own.
  action: "⚙",
  stream: "~",
};

const TAB_LABELS: Record<ConsoleTab, string> = {
  all: "All",
  errors: "Errors",
  // Labelled "Audit" to match the sidebar's Audit trail, which is the org-wide
  // view of these same rows. The internal kind stays `governance`: renaming it
  // would churn the console logic, the locked rules in the design doc, and the
  // tests, for no user-visible gain.
  governance: "Audit",
};

const BREAK_BAND_BACKGROUND =
  "repeating-linear-gradient(135deg, var(--border-subtle) 0 3px, transparent 3px 6px)";

const HEADER_DIVIDER = <span aria-hidden className="h-4 w-px shrink-0 bg-[var(--border-subtle)]" />;

const QUIET_BUTTON_CLASS =
  "shrink-0 cursor-pointer rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:text-[var(--text-disabled)]";
const PILL_CLASS =
  "shrink-0 cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";
const PILL_ACTIVE = "bg-[var(--bg-tertiary)] text-[var(--text-primary)]";
const PILL_QUIET = "text-[var(--text-muted)] hover:text-[var(--text-secondary)]";
const MONO_BODY_CLASS =
  "min-h-0 flex-1 overflow-y-auto font-mono text-[11px] leading-[18px] tracking-mono tabular-nums";

function ConsoleRow({
  line,
  onSelectNode,
}: {
  line: ConsoleLine;
  onSelectNode: (nodeId: string) => void;
}) {
  const timeZone = useTimeZone();
  const nodeId = line.nodeId;
  const textColor =
    line.level === "error" ? ERROR_TEXT : line.level === "warn" ? WARN_TEXT : undefined;
  const governance = line.kind === "governance";
  const rowClass = cn(
    "flex w-full items-baseline gap-2 border-l-2 border-solid py-px pl-2.5 pr-3 text-left",
    !governance && "border-transparent",
    nodeId != null &&
      "cursor-pointer transition-colors duration-fast ease-out hover:bg-[var(--bg-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
  );
  const rowStyle = governance ? { borderLeftColor: GOVERNANCE_ACCENT } : undefined;
  const content = (
    <>
      <span className="shrink-0 text-[var(--text-disabled)]">{formatConsoleTime(line.ts, timeZone)}</span>
      <span
        aria-hidden
        className={cn("w-3 shrink-0 text-center", !governance && "text-[var(--text-muted)]")}
        style={governance ? { color: GOVERNANCE_ACCENT } : undefined}
      >
        {KIND_GLYPHS[line.kind]}
      </span>
      <span
        className="min-w-0 flex-1 whitespace-pre-wrap break-words"
        style={textColor ? { color: textColor } : undefined}
      >
        {line.text}
      </span>
    </>
  );
  return (
    <li className="m-0">
      {nodeId != null ? (
        <button type="button" onClick={() => onSelectNode(nodeId)} className={rowClass} style={rowStyle}>
          {content}
        </button>
      ) : (
        <div className={rowClass} style={rowStyle}>
          {content}
        </div>
      )}
    </li>
  );
}

/** The run view's waterfall: the same bars, readings and step card as the run page's timeline. */
function TimelineView({
  waterfall,
  filtered,
  steps,
  actions,
  onSelectNode,
}: {
  waterfall: Waterfall;
  filtered: boolean;
  steps: readonly RunStepDetail[];
  actions: readonly RunStepAction[];
  onSelectNode: (nodeId: string) => void;
}) {
  const { t: tr } = useTranslation("common");
  // Every row's track shares the header's width, so one measurement places every reading.
  const trackRef = useRef<HTMLDivElement>(null);
  const trackPx = useElementWidth(trackRef, 0);
  // Indexed once per stream frame rather than searched once per row.
  const stepByRef = useMemo(() => {
    const byRef = new Map<string, RunStepDetail>();
    for (const s of steps) {
      const key = `${s.nodeId}:${s.loopIndex}`;
      if (!byRef.has(key)) byRef.set(key, s);
    }
    return byRef;
  }, [steps]);
  const toolCallsByStep = useMemo(() => countByStep(actions), [actions]);
  if (waterfall.rows.length === 0) {
    return (
      <div className={MONO_BODY_CLASS}>
        <p className="m-0 px-3 py-2 text-[var(--text-muted)]">
          {filtered ? tr("workflow.noStepsMatchFilters", "No steps match the current filters.") : tr("workflow.noActivityYet", "No activity yet.")}
        </p>
      </div>
    );
  }
  const axisSpan = Math.max(waterfall.axisSpan, 1);
  const pct = (units: number) => (units / axisSpan) * 100;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 text-small">
      <div className="flex items-center gap-3 pb-1.5 text-[11px] tabular-nums text-[var(--text-disabled)]">
        <span className="w-[140px] shrink-0" aria-hidden />
        <div ref={trackRef} className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <span>0s</span>
          {waterfall.breaks.length > 0 ? (
            <span className="min-w-0 truncate">{tr("workflow.waitTimeCollapsed", "wait time collapsed")}</span>
          ) : null}
          <span>{formatDurationMs(waterfall.windowMs)}</span>
        </div>
      </div>
      <ol className="m-0 flex list-none flex-col p-0">
        {waterfall.rows.map((row, index) => {
          const step = stepByRef.get(`${row.ref.nodeId}:${row.ref.iteration}`) ?? null;
          const duration = formatDurationMs(row.durationMs);
          const cost = stepCost(step?.cost);
          return (
            <li
              key={`${row.ref.nodeId}:${row.ref.iteration ?? "c"}:${index}`}
              className="m-0 flex items-center gap-3 rounded-[6px] px-1 py-1.5 transition-colors duration-fast ease-out hover:bg-[var(--bg-secondary)]"
            >
              <Tooltip label={row.label}>
                <button
                  type="button"
                  onClick={() => onSelectNode(row.ref.nodeId)}
                  className="w-[140px] shrink-0 cursor-pointer truncate rounded-[4px] text-left text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  {row.label}
                </button>
              </Tooltip>
              <div className="relative h-[18px] min-w-0 flex-1">
                {waterfall.breaks.map((brk) => (
                  <span
                    key={brk.axisStart}
                    aria-hidden
                    className="absolute h-full min-w-[26px] rounded-[2px]"
                    style={{ left: `${pct(brk.axisStart)}%`, width: `${pct(brk.axisWidth)}%`, background: BREAK_BAND_BACKGROUND }}
                  />
                ))}
                {step != null ? (
                  <StepBar
                    bar={{ leftPct: pct(row.axisStart), widthPct: Math.max(pct(row.axisWidth), 0.4) }}
                    chip={runStatusChip(row.status)}
                    waiting={row.compressed}
                    live={row.status === "running"}
                    failed={row.status === "failed"}
                    duration={duration}
                    cost={cost}
                    trackPx={trackPx}
                    cardLabel={tr("logs.card.open", "Details for {{name}}", { name: row.label })}
                    card={
                      <StepCard
                        nodeType={step.nodeType}
                        name={row.label}
                        subtitle={step.model}
                        status={row.status}
                        started={`+${formatDurationMs(row.startMs)}`}
                        duration={duration}
                        cost={cost}
                        tokens={step.tokenUsage}
                        toolCalls={toolCallsByStep.get(step.id) ?? 0}
                        input={step.inputData}
                        onOpen={() => onSelectNode(row.ref.nodeId)}
                      />
                    }
                  />
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function useLiveClock(active: boolean, intervalMs = 1_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [active, intervalMs]);
  return now;
}

export function RunConsole({
  detail,
  steps,
  status,
  streamNotes,
  nodeNames,
  onSelectNode,
  collapsed,
  onToggleCollapsed,
}: {
  detail: RunDetail | null;
  steps: RunStepDetail[];
  status: WorkflowRunStatus | null;
  streamNotes: StreamNote[];
  nodeNames?: Map<string, string>;
  onSelectNode: (nodeId: string) => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}) {
  const { t: tr } = useTranslation("common");
  const [view, setView] = useState<ConsoleView>("console");
  const [tab, setTab] = useState<ConsoleTab>("all");
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [follow, setFollow] = useState(true);

  const effectiveStatus = status ?? detail?.status ?? null;
  const terminal = effectiveStatus != null && isTerminalRunStatus(effectiveStatus);

  const lines = useMemo(
    () => buildConsoleLines(detail, steps, streamNotes, status, nodeNames),
    [detail, steps, streamNotes, status, nodeNames],
  );
  const visibleLines = useMemo(
    () => filterConsoleLines(lines, { tab, nodeId, query }),
    [lines, tab, nodeId, query],
  );
  const nodeIds = useMemo(() => consoleNodeIds(lines), [lines]);
  const nodeLabels = useMemo(() => {
    const map = new Map<string, string>(nodeNames);
    for (const s of steps) {
      if (!map.has(s.nodeId)) map.set(s.nodeId, stepDisplayName(s));
    }
    return map;
  }, [nodeNames, steps]);
  // A live window is floored at "now", which has to be its own state: reading
  // the clock inside the memo froze the floor at the last step change, and a
  // long agent node emits nothing between its start and its finish - exactly
  // the case the growing bar exists for, left at zero width for minutes.
  const liveTimeline = !terminal && view === "timeline" && !collapsed;
  const nowMs = useLiveClock(liveTimeline);
  const waterfall = useMemo(
    () => buildWaterfall(steps, detail, terminal ? undefined : nowMs, nodeNames),
    [terminal, nowMs, steps, detail, nodeNames],
  );
  const actionNodeIds = useMemo(
    () => new Set((detail?.actions ?? []).map((action) => action.nodeId)),
    [detail],
  );
  const visibleWaterfall = useMemo(
    () => filterWaterfall(waterfall, { tab, nodeId, query }, actionNodeIds),
    [waterfall, tab, nodeId, query, actionNodeIds],
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const { pinToBottom } = useStreamStickToBottom(scrollRef, {
    isStreaming: follow && view === "console" && !collapsed,
    scrollTrigger: visibleLines,
    mountTrigger: `${detail?.id ?? ""}:${view}:${collapsed}`,
  });
  const toggleFollow = () => {
    if (!follow) pinToBottom();
    setFollow(!follow);
  };

  return (
    <section
      aria-label={tr("workflow.console.region", "Run console")}
      className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--bg-primary)]"
    >
      <div className="flex h-8 shrink-0 items-center gap-1.5 border-b border-solid border-[var(--border-subtle)] px-2">
        <SegmentedControl<ConsoleView>
          size="xs"
          aria-label={tr("workflow.console.view", "Console view")}
          value={view}
          onValueChange={setView}
          options={[
            { value: "console", label: tr("workflow.console", "Console") },
            {
              value: "timeline",
              label: tr("workflow.timeline", "Timeline"),
            },
          ]}
        />
        {HEADER_DIVIDER}
        <div className="flex shrink-0 items-center gap-1" role="group" aria-label={tr("workflow.console.filters", "Console filters")}>
          {(Object.keys(TAB_LABELS) as ConsoleTab[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={cn(PILL_CLASS, tab === t ? PILL_ACTIVE : PILL_QUIET)}
            >
              {t === "all"
                ? tr("workflow.filterAll", "All")
                : t === "errors"
                  ? tr("workflow.filterErrors", "Errors")
                  : tr("workflow.filterAudit", TAB_LABELS[t])}
            </button>
          ))}
        </div>
        {HEADER_DIVIDER}
        <Menu>
          <MenuTrigger asChild>
            <button
              type="button"
              aria-label={tr("workflow.console.filterByNode", "Filter by node")}
              className={cn(
                QUIET_BUTTON_CLASS,
                "flex min-w-0 items-center gap-1 text-[var(--text-secondary)] hover:bg-[var(--bg-tertiary)]",
              )}
            >
              <span className="max-w-[120px] truncate">
                {nodeId ? (nodeLabels.get(nodeId) ?? tr("workflow.step.fallback", "Step")) : tr("workflow.allNodes", "All nodes")}
              </span>
              <ChevronDown
                className="size-3 shrink-0 text-[var(--text-muted)]"
                strokeWidth={2}
                aria-hidden
              />
            </button>
          </MenuTrigger>
          <MenuContent align="start">
            <MenuItem onSelect={() => setNodeId(null)}>{tr("workflow.allNodes", "All nodes")}</MenuItem>
            {nodeIds.map((id) => (
              <MenuItem key={id} onSelect={() => setNodeId(id)}>
                {nodeLabels.get(id) ?? tr("workflow.step.fallback", "Step")}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={tr("workflow.search", "Search")}
          aria-label={tr("workflow.console.search", "Search console")}
          className="h-6 min-w-0 flex-1 rounded-[6px] border-none bg-transparent px-1.5 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        />
        <button
          type="button"
          onClick={toggleFollow}
          aria-pressed={follow}
          className={cn(PILL_CLASS, follow ? PILL_ACTIVE : PILL_QUIET)}
        >
          {tr("workflow.follow", "Follow")}
        </button>
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={
            collapsed
              ? tr("workflow.console.expand", "Expand console")
              : tr("workflow.console.collapse", "Collapse console")
          }
          aria-expanded={!collapsed}
          className={cn(
            QUIET_BUTTON_CLASS,
            "px-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]",
          )}
        >
          {collapsed ? (
            <ChevronUp className="size-3.5" strokeWidth={2} aria-hidden />
          ) : (
            <ChevronDown className="size-3.5" strokeWidth={2} aria-hidden />
          )}
        </button>
      </div>

      {collapsed ? null : view === "timeline" ? (
        <TimelineView
          waterfall={visibleWaterfall}
          filtered={visibleWaterfall.rows.length < waterfall.rows.length}
          steps={steps}
          actions={detail?.actions ?? []}
          onSelectNode={onSelectNode}
        />
      ) : (
        <div ref={scrollRef} className={cn(MONO_BODY_CLASS, "py-1")}>
          {lines.length === 0 ? (
            <p className="m-0 px-3 py-1 text-[var(--text-muted)]">{tr("workflow.noActivityYet", "No activity yet.")}</p>
          ) : visibleLines.length === 0 ? (
            <p className="m-0 px-3 py-1 text-[var(--text-muted)]">
              {tr("workflow.noLinesMatchFilters", "No lines match the current filters.")}
            </p>
          ) : (
            <ol className="m-0 flex list-none flex-col p-0 text-[var(--text-secondary)]">
              {visibleLines.map((line) => (
                <ConsoleRow key={line.id} line={line} onSelectNode={onSelectNode} />
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
