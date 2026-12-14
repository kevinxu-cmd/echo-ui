
export const LOGS_SORT_FIELDS = [
  "started_at",
  "total_rounds",
  "avg_alignment_score",
  "title",
  "agent",
] as const;

export type LogsSortField = (typeof LOGS_SORT_FIELDS)[number];
export type LogsSortOrder = "asc" | "desc";

export type LogsSort = { sort: LogsSortField; order: LogsSortOrder };

export function isLogsSortField(value: unknown): value is LogsSortField {
  return (LOGS_SORT_FIELDS as readonly unknown[]).includes(value);
}

export function isLogsSortOrder(value: unknown): value is LogsSortOrder {
  return value === "asc" || value === "desc";
}

function defaultLogsSortOrder(field: LogsSortField): LogsSortOrder {
  return field === "title" || field === "agent" ? "asc" : "desc";
}

export function parseLogsSort(params: URLSearchParams): LogsSort | null {
  const sort = params.get("sort");
  if (!isLogsSortField(sort)) return null;
  const order = params.get("order");
  return { sort, order: isLogsSortOrder(order) ? order : defaultLogsSortOrder(sort) };
}

function toggleLogsSort(current: LogsSort | null, field: LogsSortField): LogsSort {
  if (current?.sort === field) {
    return { sort: field, order: current.order === "desc" ? "asc" : "desc" };
  }
  return { sort: field, order: defaultLogsSortOrder(field) };
}

export function sortedSearchParams(
  params: URLSearchParams,
  field: LogsSortField,
): URLSearchParams {
  const next = new URLSearchParams(params);
  const toggled = toggleLogsSort(parseLogsSort(params), field);
  next.set("sort", toggled.sort);
  next.set("order", toggled.order);
  next.delete("cursor");
  return next;
}

export const LOGS_CHAT_SORT_COLUMNS = {
  title: "title",
  agent: "agent",
  rounds: "total_rounds",
  score: "avg_alignment_score",
  started: "started_at",
} as const satisfies Record<string, LogsSortField>;

type LogsChatSortColumn = keyof typeof LOGS_CHAT_SORT_COLUMNS;

const LOGS_SORT_FIELD_TO_COLUMN = Object.fromEntries(
  Object.entries(LOGS_CHAT_SORT_COLUMNS).map(([column, field]) => [field, column]),
) as Record<LogsSortField, LogsChatSortColumn>;

export function logsChatSortField(column: string): LogsSortField {
  return (LOGS_CHAT_SORT_COLUMNS as Record<string, LogsSortField>)[column] ?? "started_at";
}

export function logsChatTableSort(
  sort: LogsSort | null,
): { key: LogsChatSortColumn; dir: LogsSortOrder } | null {
  if (!sort) return null;
  return { key: LOGS_SORT_FIELD_TO_COLUMN[sort.sort], dir: sort.order };
}
