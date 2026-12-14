
import {
  defaultRunOrder,
  parseRunsQuery,
  type RunSortKey,
  type RunSortOrder,
} from "~/components/runs/runs-url-state";
import { RUN_STATUS_NAMES } from "~/lib/workflows.mappers";
import {
  LOGS_TZ_PARAM,
  rangeQuery,
  resolveLogsRange,
  resolveTimeZone,
} from "~/utils/audit-logs-range";

export { defaultRunOrder };

const LOGS_TABS = ["overview", "chats", "workflows"] as const;
export type LogsTab = (typeof LOGS_TABS)[number];

const DEFAULT_LOGS_TAB: LogsTab = "overview";

const SHARED_FILTER_PARAMS = ["q", "range", "date_from", "date_to"] as const;

const LOGS_TAB_PATHS: Record<LogsTab, string> = {
  overview: "/audit-logs",
  chats: "/audit-logs/chats",
  workflows: "/audit-logs/workflows",
};

export function logsTabPath(tab: LogsTab): string {
  return LOGS_TAB_PATHS[tab];
}

export function logsTabFromPathname(pathname: string): LogsTab {
  for (const tab of ["chats", "workflows"] as const) {
    const base = LOGS_TAB_PATHS[tab];
    if (pathname === base || pathname.startsWith(`${base}/`)) return tab;
  }
  return DEFAULT_LOGS_TAB;
}

export function logsTabSearchParams(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams();
  for (const key of SHARED_FILTER_PARAMS) {
    const value = params.get(key)?.trim();
    if (value) next.set(key, value);
  }
  return next;
}

export function logsTabHref(params: URLSearchParams, tab: LogsTab): string {
  const search = logsTabSearchParams(params).toString();
  return search ? `${logsTabPath(tab)}?${search}` : logsTabPath(tab);
}

export function runDetailPath(runId: string, search?: URLSearchParams): string {
  const path = `${LOGS_TAB_PATHS.workflows}/run/${encodeURIComponent(runId)}`;
  const tz = search?.get(LOGS_TZ_PARAM)?.trim();
  return tz ? `${path}?${new URLSearchParams({ [LOGS_TZ_PARAM]: tz }).toString()}` : path;
}

export function workflowRunsPath(workflowId: string, search?: URLSearchParams): string {
  const path = `${LOGS_TAB_PATHS.workflows}/${encodeURIComponent(workflowId)}`;
  if (!search) return path;
  const next = new URLSearchParams(search);
  next.delete("workflow_id");
  next.delete("cursor");
  const qs = next.toString();
  return qs ? `${path}?${qs}` : path;
}

export type WorkflowRunsQuery = {
  workflowId?: string;
  status?: string;
  q?: string;
  dateFrom?: string;
  dateTo?: string;
  sort: RunSortKey;
  order: RunSortOrder;
};

export function workflowRunsQueryFromSearchParams(
  params: URLSearchParams,
  now: number = Date.now(),
  fallbackZone = "UTC",
): WorkflowRunsQuery {
  const { sort } = parseRunsQuery(params);
  const rawOrder = params.get("order")?.trim();
  const status = params.get("status")?.trim();
  return {
    workflowId: params.get("workflow_id")?.trim() || undefined,
    status: (RUN_STATUS_NAMES as readonly string[]).includes(status ?? "") ? status : undefined,
    q: params.get("q")?.trim() || undefined,
    ...rangeQuery(resolveLogsRange(params, now, null, fallbackZone), resolveTimeZone(params, fallbackZone)),
    sort,
    order: rawOrder === "asc" || rawOrder === "desc" ? rawOrder : defaultRunOrder(sort),
  };
}

export function runSortHref(
  params: URLSearchParams,
  sort: WorkflowRunsQuery["sort"],
  order: "asc" | "desc",
  pathname: string = LOGS_TAB_PATHS.workflows,
): string {
  const next = new URLSearchParams(params);
  next.delete("tab");
  next.delete("workflow_id");
  next.set("sort", sort);
  next.set("order", order);
  next.delete("cursor");
  return `${pathname}?${next.toString()}`;
}

export function legacyAuditLogsRedirect(url: URL): string | null {
  const tabRaw = url.searchParams.get("tab")?.trim();
  const workflowId = url.searchParams.get("workflow_id")?.trim();
  if (!tabRaw && !workflowId) return null;
  const tab: LogsTab = (LOGS_TABS as readonly string[]).includes(tabRaw ?? "")
    ? (tabRaw as LogsTab)
    : workflowId
      ? "workflows"
      : DEFAULT_LOGS_TAB;
  const next = new URLSearchParams(url.searchParams);
  next.delete("tab");
  next.delete("workflow_id");
  next.delete("cursor");
  const qs = next.toString();
  const path = tab === "workflows" && workflowId ? workflowRunsPath(workflowId) : logsTabPath(tab);
  return qs ? `${path}?${qs}` : path;
}
