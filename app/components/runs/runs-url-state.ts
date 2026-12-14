import { RUN_STATUS_NAMES, type WorkflowRunStatus } from "~/lib/workflows.mappers";

const RUN_SORT_KEYS = ["created_at", "duration", "status", "workflow"] as const;
export type RunSortKey = (typeof RUN_SORT_KEYS)[number];

const RUN_SORT_ORDERS = ["asc", "desc"] as const;
export type RunSortOrder = (typeof RUN_SORT_ORDERS)[number];

export function defaultRunOrder(sort: RunSortKey): RunSortOrder {
  return sort === "workflow" ? "asc" : "desc";
}

export const RUN_GRAINS = ["workflow", "run"] as const;
export type RunGrain = (typeof RUN_GRAINS)[number];

const DEFAULT_GRAIN: RunGrain = "workflow";


export const RUN_TRIGGER_VALUES = [
  "manual",
  "api",
  "cron",
  "webhook",
  "event",
  "file_upload",
] as const;

export const RUN_RANGES = ["24h", "7d", "30d", "90d", "all"] as const;
export type RunRange = (typeof RUN_RANGES)[number];

export const DEFAULT_RANGE: RunRange = "30d";

export const RUNS_PAGE_SIZE = 50;

const RANGE_DAYS: Record<Exclude<RunRange, "all">, number> = {
  "24h": 1,
  "7d": 7,
  "30d": 30,
  "90d": 90,
};

export type RunsQueryState = {
  grain: RunGrain;
  workflowIds: string[];
  statuses: WorkflowRunStatus[];
  triggers: string[];
  range: RunRange;
  q: string;
  sort: RunSortKey;
  order: RunSortOrder;
  page: number;
};

export const DEFAULT_RUNS_QUERY: RunsQueryState = {
  grain: DEFAULT_GRAIN,
  workflowIds: [],
  statuses: [],
  triggers: [],
  range: DEFAULT_RANGE,
  q: "",
  sort: "created_at",
  order: "desc",
  page: 1,
};

function oneOf<T extends string>(allowed: readonly T[], value: string | null): T | null {
  return value != null && (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

function allOf<T extends string>(allowed: readonly T[], values: readonly string[]): T[] {
  const picked = new Set(values);
  return allowed.filter((value) => picked.has(value));
}

function idsOf(values: readonly string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort();
}

export function toggleValue<T extends string>(values: readonly T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

export function parseRunsQuery(params: URLSearchParams): RunsQueryState {
  const page = Number.parseInt(params.get("page") ?? "", 10);
  return {
    grain: oneOf(RUN_GRAINS, params.get("grain")) ?? DEFAULT_GRAIN,
    workflowIds: idsOf(params.getAll("workflow")),
    statuses: allOf(RUN_STATUS_NAMES, params.getAll("status")),
    triggers: allOf(RUN_TRIGGER_VALUES, params.getAll("trigger")),
    range: oneOf(RUN_RANGES, params.get("range")) ?? DEFAULT_RANGE,
    q: params.get("q")?.trim() ?? "",
    sort: oneOf(RUN_SORT_KEYS, params.get("sort")) ?? "created_at",
    order: oneOf(RUN_SORT_ORDERS, params.get("order")) ?? "desc",
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

export function runsQueryToParams(state: RunsQueryState): URLSearchParams {
  const params = new URLSearchParams();
  if (state.grain !== DEFAULT_GRAIN) params.set("grain", state.grain);
  for (const id of idsOf(state.workflowIds)) params.append("workflow", id);
  for (const status of allOf(RUN_STATUS_NAMES, state.statuses)) params.append("status", status);
  for (const trigger of allOf(RUN_TRIGGER_VALUES, state.triggers)) params.append("trigger", trigger);
  if (state.range !== DEFAULT_RANGE) params.set("range", state.range);
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.sort !== "created_at") params.set("sort", state.sort);
  if (state.order !== "desc") params.set("order", state.order);
  if (state.page > 1) params.set("page", String(state.page));
  return params;
}

export function withRunsFilter(
  state: RunsQueryState,
  patch: Partial<Omit<RunsQueryState, "page">>,
): RunsQueryState {
  return { ...state, ...patch, page: 1 };
}

export function rangeToDates(range: RunRange, nowMs: number): { dateFrom: string | null } {
  if (range === "all") return { dateFrom: null };
  const days = RANGE_DAYS[range];
  return { dateFrom: new Date(nowMs - days * 24 * 60 * 60 * 1000).toISOString() };
}

export function runsQueryIsFiltered(state: RunsQueryState): boolean {
  return (
    state.workflowIds.length > 0 ||
    state.statuses.length > 0 ||
    state.triggers.length > 0 ||
    state.range !== DEFAULT_RANGE ||
    state.q.trim() !== ""
  );
}

export function totalPages(total: number, pageSize: number = RUNS_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(total / Math.max(pageSize, 1)));
}
