/**
 * Pure derivations for the published Overview page.
 *
 * Everything here is computed from the definition graph, the tool-agent feed,
 * and the fetched run window - never authored - so the hero tool grid, the
 * delivery chips, and the How-it-works counts cannot drift from the graph.
 *
 * Reliability figures are honest about their basis: `fetchWorkflowRuns` returns
 * one fixed page (up to 100 runs), so stats describe that window and say so,
 * until the backend aggregate endpoint (design doc section 5, ask 2) lands.
 */


import type { CanvasAgent } from "~/components/workflow/canvas-model";
import { toolAgentIconSlug } from "~/components/workflow/palette-model";
import type { RunSummary, ToolAgent, WorkflowRunStatus } from "~/lib/workflows.mappers";
import { isTerminalRunStatus } from "~/lib/workflow-view";
import { tr } from "~/lib/tr";

// ─────────────────────────────────────────────────────────────────────────────
// Connectors: what the workflow touches
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One integration the workflow uses, at connector granularity.
 *
 * Deliberately NOT one entry per tool id: a single connector carries a dozen
 * actions, and listing them all buries the answer an adopter wants ("does this
 * touch HubSpot?") under registry detail. The write flag still comes from the
 * underlying action ids, so "what will this modify" survives the collapse.
 */
export type WorkflowConnector = {
  /** Tool-agent id - the join key, one per connector. */
  id: string;
  /** Slug for the provider icon registry, resolved the same way the canvas does. */
  iconSlug: string;
  /** The tool agent's human name ("HubSpot", "Web Research"). */
  label: string;
  /** True when any tool enabled on this connector mutates an external system. */
  writes: boolean;
};

/**
 * Write-capable verbs, matched against the first `_`-segment of the action part
 * of a tool id. The registry's verb vocabulary partitions cleanly (recon over
 * every provider definition); the three arbitrary-execution tools that a verb
 * check cannot classify are hardcoded below.
 */
const WRITE_VERBS = new Set([
  "create",
  "update",
  "send",
  "add",
  "append",
  "delete",
  "reply",
  "comment",
  "trash",
  "transition",
  "complete",
  "upload",
  "insert",
  "index",
  "suspend",
  "acknowledge",
  "resolve",
  "respond",
]);

/** Arbitrary SQL / job / HTTP execution: cannot be verb-classified, can write. */
const ARBITRARY_WRITE_IDS = new Set([
  "databricks.execute_sql",
  "supabase.execute_sql",
  "databricks.run_job",
  "http.request",
]);

/** "what will this modify?" - the classification the hero grid surfaces. */
export function isWriteTool(toolId: string): boolean {
  if (ARBITRARY_WRITE_IDS.has(toolId)) return true;
  const dot = toolId.indexOf(".");
  const action = dot >= 0 ? toolId.slice(dot + 1) : toolId;
  if (dot < 0) return false; // credential-less tools (web_search) are read-only
  const underscore = action.indexOf("_");
  const verb = underscore >= 0 ? action.slice(0, underscore) : action;
  return WRITE_VERBS.has(verb);
}

/**
 * The built-in web search tool. It needs no credential and belongs to no
 * provider, so no tool agent "owns" it: an ordinary library agent can enable it
 * on its own. Without the synthetic connector below, such a workflow searches
 * the live web and says nothing about it in the identity row - the one place an
 * adopter looks to see what a workflow touches.
 */
const WEB_SEARCH_TOOL_ID = "web_search";

/** Namespaced so it can never collide with a tool agent's id. */
const WEB_SEARCH_CONNECTOR_ID = "builtin:web_search";

/**
 * Every distinct connector the workflow uses, in first-appearance order over
 * the graph's agent nodes (graph order is what the canvas draws), honoring each
 * node's `enabledToolIds`.
 *
 * A connector counts as writing if ANY node that uses it leaves a write action
 * enabled.
 *
 * A node whose tool agent covers what it enables is represented by that agent's
 * own tile (the Web Research agent stands for its own searching). Web search
 * enabled anywhere else earns the built-in tile instead.
 */
export function collectWorkflowConnectors(
  agents: readonly CanvasAgent[],
  toolAgents: readonly ToolAgent[],
): WorkflowConnector[] {
  const byAgentId = new Map(toolAgents.map((ta) => [ta.id, ta]));
  const order: string[] = [];
  const byConnector = new Map<string, WorkflowConnector>();

  for (const node of agents) {
    const enabledSet = new Set(node.enabledToolIds ?? []);
    const toolAgent = node.agentId ? byAgentId.get(node.agentId) : undefined;
    const enabled = toolAgent?.toolIds.filter((toolId) => enabledSet.has(toolId)) ?? [];

    if (toolAgent == null || enabled.length === 0) {
      // No connector speaks for this node; the built-in still might.
      if (enabledSet.has(WEB_SEARCH_TOOL_ID) && !byConnector.has(WEB_SEARCH_CONNECTOR_ID)) {
        order.push(WEB_SEARCH_CONNECTOR_ID);
        byConnector.set(WEB_SEARCH_CONNECTOR_ID, {
          id: WEB_SEARCH_CONNECTOR_ID,
          iconSlug: WEB_SEARCH_TOOL_ID,
          label: tr("workflow.published.webSearch", "Web search"),
          // Reading the public web changes nothing on the other end.
          writes: false,
        });
      }
      continue;
    }
    const writes = enabled.some(isWriteTool);

    const existing = byConnector.get(toolAgent.id);
    if (existing) {
      existing.writes = existing.writes || writes;
      continue;
    }
    order.push(toolAgent.id);
    byConnector.set(toolAgent.id, {
      id: toolAgent.id,
      iconSlug: toolAgentIconSlug(toolAgent),
      label: toolAgent.name,
      writes,
    });
  }

  return order.map((id) => byConnector.get(id)!);
}

// ─────────────────────────────────────────────────────────────────────────────
// "What you get": derived delivery destinations
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Where the workflow's output lands: the connectors it writes to. Derived,
 * never authored, so the chips cannot go stale when a version changes the graph.
 */
export function collectDeliveryDestinations(
  connectors: readonly WorkflowConnector[],
): WorkflowConnector[] {
  return connectors.filter((connector) => connector.writes);
}

// ─────────────────────────────────────────────────────────────────────────────
// "Is it reliable"
// ─────────────────────────────────────────────────────────────────────────────

/** Bars in the recent-outcome strip. */
export const OUTCOME_STRIP_SIZE = 24;

export type ReliabilityStats = {
  /** Terminal runs the rate/duration/cost figures are computed over. */
  sampleSize: number;
  /** 0..1 over terminal runs; null when no run has finished. */
  successRate: number | null;
  medianDurationMs: number | null;
  /** Slowest-5% boundary. */
  p95DurationMs: number | null;
  meanCost: number | null;
  meanTokens: number | null;
  /** Up to the last 24 outcomes, oldest first - render newest at the right. */
  recentOutcomes: WorkflowRunStatus[];
  recentFailed: number;
  recentWaiting: number;
};

export function percentile(sortedAsc: readonly number[], p: number): number | null {
  if (sortedAsc.length === 0) return null;
  const index = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil(p * sortedAsc.length) - 1));
  return sortedAsc[index];
}

export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function deriveReliability(runs: readonly RunSummary[]): ReliabilityStats {
  const scoped = [...runs].sort((a, b) => b.createdAt - a.createdAt);

  const terminal = scoped.filter((run) => isTerminalRunStatus(run.status));
  const succeeded = terminal.filter((run) => run.status === "succeeded");
  const durations = terminal
    .map((run) => run.durationMs)
    .filter((ms): ms is number => ms != null && ms >= 0)
    .sort((a, b) => a - b);
  const costs = terminal
    .map((run) => run.totalCost)
    .filter((cost): cost is number => cost != null);
  const tokens = terminal
    .map((run) => run.totalTokens)
    .filter((count): count is number => count != null);

  const recent = scoped.slice(0, OUTCOME_STRIP_SIZE);
  const recentOutcomes = recent.map((run) => run.status).reverse();

  return {
    sampleSize: terminal.length,
    successRate: terminal.length > 0 ? succeeded.length / terminal.length : null,
    medianDurationMs: percentile(durations, 0.5),
    p95DurationMs: percentile(durations, 0.95),
    meanCost: mean(costs),
    meanTokens: mean(tokens),
    recentOutcomes,
    recentFailed: recent.filter((run) => run.status === "failed").length,
    recentWaiting: recent.filter((run) => run.status === "waiting").length,
  };
}

/** "96.4%" - one decimal, matching the mockup. */
export function formatSuccessRate(rate: number | null): string | null {
  if (rate == null) return null;
  return `${(rate * 100).toFixed(1)}%`;
}
