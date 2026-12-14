
import { ECHO_STATE_COLORS, echoStateLabel, type EchoState } from "~/utils/echo-fsm-colors";
import { runStatusChip } from "~/lib/workflow-view";
import type { OrgRunStats, WorkflowRunRollup, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { needsAttention, rollupSections } from "~/utils/workflow-rollups";

export type ScopeChip = {
  value: string;
  label: string;
  i18nKey?: string;
  color: string | null;
};

type RollupScope = "attention" | "healthy";

const ALL_CHIP: ScopeChip = { value: "", label: "All", i18nKey: "logs.scopeAll", color: null };

export function parseRollupScope(params: URLSearchParams): RollupScope | null {
  const raw = params.get("scope")?.trim();
  return raw === "attention" || raw === "healthy" ? raw : null;
}

export function rollupScopeChips(rollups: readonly WorkflowRunRollup[]): ScopeChip[] {
  const attention = rollups.filter(needsAttention).length;
  const healthy = rollups.length - attention;
  if (attention === 0 || healthy === 0) return [];
  return [
    ALL_CHIP,
    {
      value: "attention",
      label: "Needs attention",
      i18nKey: "logs.scopeNeedsAttention",
      color: "var(--accent-red)",
    },
    {
      value: "healthy",
      label: "Healthy",
      i18nKey: "logs.scopeHealthy",
      color: "var(--accent-green)",
    },
  ];
}

export function applyRollupScope(
  rollups: readonly WorkflowRunRollup[],
  scope: RollupScope | null,
): WorkflowRunRollup[] {
  const sections = rollupSections(rollups);
  return sections
    .filter((section) => scope == null || section.key === scope)
    .flatMap((section) => section.rollups);
}

const RUN_ATTENTION_STATUSES = ["failed", "waiting"] as const satisfies readonly WorkflowRunStatus[];

export function runScopeChips(
  stats: OrgRunStats,
  activeStatus: string,
  totals?: { total: number; failed: number; waiting: number },
): ScopeChip[] {
  const counts = totals ?? stats;
  const chips: ScopeChip[] = RUN_ATTENTION_STATUSES.filter((status) => counts[status] > 0).map(
    (status) => ({
      value: status,
      label: runStatusChip(status).label,
      i18nKey: `runStatus.${status}`,
      color: runStatusChip(status).color,
    }),
  );
  const covered = new Set<string>(RUN_ATTENTION_STATUSES);
  if (activeStatus !== "" && !covered.has(activeStatus)) {
    chips.push({
      value: activeStatus,
      label: runStatusChip(activeStatus as WorkflowRunStatus).label,
      i18nKey: `runStatus.${activeStatus}`,
      color: "var(--text-muted)",
    });
  }
  if (chips.length === 0) return [];
  return [ALL_CHIP, ...chips];
}

const CHAT_ATTENTION_STATES = ["severeDrift", "assistantRefusal"] as const satisfies readonly EchoState[];

export function chatScopeChips(activeState: string): ScopeChip[] {
  const chips: ScopeChip[] = CHAT_ATTENTION_STATES.map((state) => ({
    value: state,
    label: echoStateLabel(state),
    i18nKey: `echo.${state}`,
    color: ECHO_STATE_COLORS[state],
  }));
  const covered = new Set<string>(CHAT_ATTENTION_STATES);
  if (activeState !== "" && !covered.has(activeState)) {
    chips.push({
      value: activeState,
      label: echoStateLabel(activeState as EchoState),
      i18nKey: `echo.${activeState}`,
      color: ECHO_STATE_COLORS[activeState as EchoState],
    });
  }
  return [ALL_CHIP, ...chips];
}
