import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import { ariaSort, SortGlyph, type ColSort } from "~/components/ui/molecules/sort-header";
import { toast } from "~/components/ui/organisms/toaster";
import type {
  DocumentSheet,
  DocumentSheetList,
  DocumentSheetRows,
  SheetCellStyle,
  SheetColumnType,
  SheetValue,
} from "~/lib/document-images";
import { requestPriorityRefresh } from "~/lib/priority-store";

const SHEET_PAGE_SIZE = 200;
const SHEET_ROW_HEIGHT = 36;
const SHEET_OVERSCAN = 20;
const SHEET_FALLBACK_VIEWPORT = 640;
const SHEET_FILTER_DELAY_MS = 300;
const SHEET_MAX_EDITS = 5_000;
const BIGINT_MIN = -(2n ** 63n);
const BIGINT_MAX = 2n ** 63n - 1n;

type Draft = { raw: string; value: SheetValue; valid: boolean };
type SheetList = DocumentSheetList | "error" | null;
type Column = DocumentSheet["columns"][number] & { index: number };

export function parseSheetValue(type: SheetColumnType, raw: string): Omit<Draft, "raw"> {
  const text = raw.trim();
  if (text === "") return { value: null, valid: true };
  if (type === "BIGINT") {
    if (!/^[+-]?\d+$/.test(text)) return { value: null, valid: false };
    const big = BigInt(text);
    if (big < BIGINT_MIN || big > BIGINT_MAX) return { value: null, valid: false };
    const number = Number(text);
    return Number.isSafeInteger(number)
      ? { value: number, valid: true }
      : { value: big.toString(), valid: true };
  }
  if (type === "DOUBLE") {
    const number = Number(text);
    return Number.isFinite(number) ? { value: number, valid: true } : { value: null, valid: false };
  }
  if (type === "BOOLEAN") {
    return text === "true" || text === "false"
      ? { value: text === "true", valid: true }
      : { value: null, valid: false };
  }
  if (type === "DATE") {
    return /^\d{4}-\d{2}-\d{2}$/.test(text)
      ? { value: text, valid: true }
      : { value: null, valid: false };
  }
  if (type === "TIMESTAMP") {
    return /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?$/.test(text)
      ? { value: text, valid: true }
      : { value: null, valid: false };
  }
  return { value: raw, valid: true };
}

function shown(value: SheetValue): string {
  return value === null ? "" : String(value);
}

function numeric(type: SheetColumnType): boolean {
  return type === "BIGINT" || type === "DOUBLE";
}

export function useSheetList(documentId: string | null) {
  const [list, setList] = useState<SheetList>(null);
  const [reloads, setReloads] = useState(0);
  useEffect(() => {
    setList(null);
  }, [documentId]);
  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/document-sheets/${encodeURIComponent(documentId)}`);
        const body = response.ok ? ((await response.json()) as DocumentSheetList) : null;
        if (!cancelled) setList(body ?? "error");
      } catch {
        if (!cancelled) setList("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [documentId, reloads]);
  const reload = useCallback(() => setReloads((current) => current + 1), []);
  return { list, setList, reload };
}

type MarkdownTable = { name: string; header: string[]; rows: string[][] };

function pipeCells(line: string): string[] {
  const body = line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "");
  return body.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
}

export function markdownTables(text: string): MarkdownTable[] {
  const lines = text.split(/\r?\n/);
  const tables: MarkdownTable[] = [];
  let name = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const heading = /^#{1,6}\s+(?:Sheet:\s*)?(.+?)\s*$/.exec(line);
    if (heading) {
      name = heading[1]!;
      continue;
    }
    const divider = lines[i + 1] ?? "";
    if (!line.trim().startsWith("|") || !/^\s*\|?\s*:?-{3,}/.test(divider)) continue;
    const table: MarkdownTable = { name, header: pipeCells(line), rows: [] };
    i += 2;
    while (i < lines.length && lines[i]!.trim().startsWith("|")) {
      table.rows.push(pipeCells(lines[i]!));
      i++;
    }
    i--;
    tables.push(table);
  }
  return tables;
}

export const SheetMarkdownTables = memo(function SheetMarkdownTables({ text }: { text: string }) {
  const tables = useMemo(() => markdownTables(text), [text]);
  if (tables.length === 0) {
    return <p className="whitespace-pre-wrap text-small text-[var(--text-secondary)]">{text}</p>;
  }
  return (
    <div className="space-y-6">
      {tables.map((table, ti) => (
        <section key={ti}>
          {table.name ? (
            <h2 className="mb-2 text-body font-medium text-[var(--text-primary)]">{table.name}</h2>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-small">
              <thead>
                <tr>
                  {table.header.map((cell, ci) => (
                    <th
                      key={ci}
                      scope="col"
                      className="border border-solid border-[var(--border-default)] bg-[var(--bg-secondary)] px-3 py-2 text-left font-medium text-[var(--text-primary)]"
                    >
                      {cell}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, ri) => (
                  <tr key={ri}>
                    {table.header.map((_, ci) => (
                      <td
                        key={ci}
                        className="border border-solid border-[var(--border-default)] px-3 py-2 text-[var(--text-secondary)]"
                      >
                        {row[ci] ?? ""}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
});

const NO_CELLS: readonly [number, string][] = [];

function firstReadable(sheets: DocumentSheet[]): number {
  return (sheets.find((sheet) => !sheet.skipped_reason) ?? sheets[0])?.number ?? 1;
}

export function SheetGrid({
  documentId,
  list,
  initialSheet = null,
  highlightCells = NO_CELLS,
  initialEditing = false,
  onList,
  onReload,
}: {
  documentId: string;
  list: DocumentSheetList;
  initialSheet?: number | null;
  highlightCells?: readonly [number, string][];
  initialEditing?: boolean;
  onList: (list: DocumentSheetList) => void;
  onReload: () => void;
}) {
  const { t, i18n } = useTranslation("common");
  const scrollRef = useRef<HTMLDivElement>(null);
  const highlighted = useMemo(
    () => new Set(highlightCells.map(([rowId, name]) => `${rowId}\u0000${name}`)),
    [highlightCells],
  );
  const target = useRef<number | null>(highlightCells[0]?.[0] ?? null);
  const [number, setNumber] = useState(
    () =>
      list.sheets.find((sheet) => sheet.number === initialSheet && !sheet.skipped_reason)?.number ??
      firstReadable(list.sheets),
  );
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ColSort | null>(null);
  const [reloads, setReloads] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(SHEET_FALLBACK_VIEWPORT);
  const [picked, setPicked] = useState<{ column: string; text: string } | null>(null);
  const [editing, setEditing] = useState(initialEditing);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  const key = [number, query, sort?.key ?? "", sort?.dir ?? "", reloads].join("\u0000");
  const keyRef = useRef(key);
  const requested = useRef(new Set<number>());
  const [pages, setPages] = useState<{
    key: string;
    number: number;
    byIndex: Record<number, DocumentSheetRows>;
  }>({ key, number, byIndex: {} });
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const loaded = useMemo(
    () => (pages.key === key || pages.number === number ? pages.byIndex : {}),
    [pages, key, number],
  );
  const firstLoaded = Object.values(loaded)[0] ?? null;
  const total = firstLoaded?.total ?? null;

  const sheet = list.sheets.find((candidate) => candidate.number === number) ?? null;
  const columns: Column[] = useMemo(
    () =>
      (sheet?.columns ?? [])
        .map((column, index) => ({ ...column, index }))
        .filter((column) => !column.derived),
    [sheet],
  );
  const rowIdsMissing = Object.values(loaded).some(
    (page) => page.row_ids.length !== page.rows.length,
  );
  const dirty = Object.keys(drafts).length > 0;
  const invalid = Object.values(drafts).some((draft) => !draft.valid);
  const tooMany = Object.keys(drafts).length > SHEET_MAX_EDITS;
  const canEdit = editing && list.can_edit && !saving && !rowIdsMissing;
  const count = total ?? 0;
  const start = Math.max(0, Math.floor(scrollTop / SHEET_ROW_HEIGHT) - SHEET_OVERSCAN);
  const end = Math.min(
    count,
    Math.ceil((scrollTop + viewport) / SHEET_ROW_HEIGHT) + SHEET_OVERSCAN,
  );
  const firstPage = Math.floor(start / SHEET_PAGE_SIZE);
  const lastPage =
    total === null ? 0 : Math.floor(Math.max(Math.min(end, total) - 1, 0) / SHEET_PAGE_SIZE);
  const formatter = useMemo(
    () => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 6 }),
    [i18n.language],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(filter.trim()), SHEET_FILTER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [filter]);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const measure = () => setViewport(element.clientHeight || SHEET_FALLBACK_VIEWPORT);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [sheet]);

  useEffect(() => {
    keyRef.current = key;
    requested.current = new Set();
    setPicked(null);
    setScrollTop(0);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [key]);

  useEffect(() => {
    const element = scrollRef.current;
    const rowId = target.current;
    if (!element || rowId === null || total === null) return;
    if (number !== initialSheet || query || sort) return;
    let found: number | undefined;
    for (const [page, body] of Object.entries(loaded)) {
      const at = body.row_ids.indexOf(rowId);
      if (at >= 0) found = Number(page) * SHEET_PAGE_SIZE + at;
    }
    const estimate = Math.max(0, Math.min(rowId - 1, total - 1));
    if (found !== undefined || loaded[Math.floor(estimate / SHEET_PAGE_SIZE)]) target.current = null;
    const row = found ?? estimate;
    element.scrollTop = Math.max(0, row * SHEET_ROW_HEIGHT - element.clientHeight / 3);
    if (found !== undefined) {
      requestAnimationFrame(() =>
        element.querySelector("td[data-cited]")?.scrollIntoView?.({ block: "nearest", inline: "center" }),
      );
    }
  }, [loaded, total, number, initialSheet, query, sort]);

  useEffect(() => {
    if (!sheet || sheet.skipped_reason) return;
    for (let page = firstPage; page <= lastPage; page++) {
      if (requested.current.has(page)) continue;
      requested.current.add(page);
      const params = new URLSearchParams({
        sheet: String(number),
        offset: String(page * SHEET_PAGE_SIZE),
        limit: String(SHEET_PAGE_SIZE),
      });
      if (query) params.set("q", query);
      if (sort) {
        params.set("sort", sort.key);
        if (sort.dir === "desc") params.set("desc", "true");
      }
      void (async () => {
        try {
          const response = await fetch(
            `/api/document-sheets/${encodeURIComponent(documentId)}?${params.toString()}`,
          );
          if (!response.ok) throw new Error(String(response.status));
          const body = (await response.json()) as DocumentSheetRows;
          if (keyRef.current !== key) return;
          setPages((current) => ({
            key,
            number,
            byIndex: { ...(current.key === key ? current.byIndex : {}), [page]: body },
          }));
        } catch {
          if (keyRef.current !== key) return;
          requested.current.delete(page);
          setFailedKey(key);
        }
      })();
    }
  }, [documentId, key, number, query, sort, sheet, firstPage, lastPage]);

  const reset = useCallback(() => {
    setDrafts({});
    setError(null);
    setStale(false);
  }, []);

  const reload = useCallback(() => {
    reset();
    setFailedKey(null);
    setReloads((current) => current + 1);
    onReload();
  }, [reset, onReload]);

  const edit = useCallback((row: number, column: string, type: SheetColumnType, raw: string) => {
    setDrafts((current) => ({
      ...current,
      [`${row}:${column}`]: { raw, ...parseSheetValue(type, raw) },
    }));
  }, []);

  const save = useCallback(async () => {
    if (!dirty || invalid || tooMany || saving) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/document-sheets/${encodeURIComponent(documentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sheet: number,
          base_version: list.content_version,
          edits: Object.entries(drafts).map(([draftKey, draft]) => {
            const split = draftKey.indexOf(":");
            return {
              row: Number(draftKey.slice(0, split)),
              column: draftKey.slice(split + 1),
              value: draft.value,
            };
          }),
        }),
      });
      if (!response.ok) {
        const failure = (await response.json().catch(() => null)) as { code?: string } | null;
        if (failure?.code === "content_version_conflict") {
          setStale(true);
          setError(
            t(
              "dataroom.documentText.stale",
              "This document changed after you opened it. Reload it to see the latest text.",
            ),
          );
          return;
        }
        setError(
          response.status === 403
            ? t("dataroom.documentText.forbidden", "You don't have permission to edit this document.")
            : response.status === 422
              ? t("dataroom.sheetGrid.invalid", "Some values don't fit their column, for example text in a number column.")
              : t("dataroom.documentText.saveFailed", "Couldn't save. Try again."),
        );
        return;
      }
      onList((await response.json()) as DocumentSheetList);
      setDrafts({});
      setReloads((current) => current + 1);
      requestPriorityRefresh();
      toast.success(t("dataroom.sheetGrid.saved", "Saved. The sheet's text was updated."));
    } catch {
      setError(t("dataroom.documentText.saveFailed", "Couldn't save. Try again."));
    } finally {
      setSaving(false);
    }
  }, [dirty, invalid, tooMany, saving, list, documentId, number, drafts, onList, t]);

  const sortBy = (column: string) => {
    setSort((current) =>
      current?.key !== column
        ? { key: column, dir: "asc" }
        : current.dir === "asc"
          ? { key: column, dir: "desc" }
          : null,
    );
  };

  const display = (column: Column, value: SheetValue): string => {
    if (value === null) return "";
    if (typeof value === "number" && numeric(column.type)) return formatter.format(value);
    return String(value);
  };

  const lit = (rowId: number, name: string) =>
    number === initialSheet && highlighted.has(`${rowId}\u0000${name}`);
  const tint = (rowId: number, column: Column) =>
    lit(rowId, column.name) ? "bg-[var(--accent-yellow-tint)]" : "";
  const stickyFirst = (c: number, bg = "bg-[var(--bg-primary)]") =>
    c === 0 ? `sticky left-14 z-[1] border-r border-solid border-[var(--border-subtle)] ${bg}` : "";

  const cell = (
    rowId: number,
    row: number,
    column: Column,
    c: number,
    value: SheetValue,
    look?: SheetCellStyle,
  ) => {
    const align = numeric(column.type) ? "text-right tabular-nums" : "text-left";
    if (!editing) {
      const text = display(column, value);
      const bg = tint(rowId, column);
      const weight = look?.bold ? "font-semibold" : "";
      const strike = look?.strike ? "line-through" : "";
      return (
        <td
          key={column.name}
          data-cited={bg ? true : undefined}
          title={text || undefined}
          onClick={() => setPicked(text ? { column: column.name, text } : null)}
          style={{
            color: look?.color ? `#${look.color}` : undefined,
            backgroundColor: look?.fill && !bg ? `#${look.fill}` : undefined,
          }}
          className={`h-9 max-w-[320px] truncate whitespace-nowrap border-b border-solid border-[var(--border-subtle)] px-3 text-small text-[var(--text-primary)] ${align} ${weight} ${strike} ${stickyFirst(c, bg || undefined)} ${bg}`}
        >
          {text}
        </td>
      );
    }
    const draft = drafts[`${rowId}:${column.name}`];
    return (
      <td
        key={column.name}
        className={`h-9 border-b border-solid border-[var(--border-subtle)] p-0 ${stickyFirst(c)}`}
      >
        <input
          aria-label={t("dataroom.sheetGrid.cell", {
            row: row + 1,
            column: column.name,
            defaultValue: "Row {{row}}, {{column}}",
          })}
          value={draft ? draft.raw : shown(value)}
          readOnly={!canEdit}
          inputMode={numeric(column.type) ? "decimal" : undefined}
          onChange={(e) => edit(rowId, column.name, column.type, e.target.value)}
          className={`h-9 w-full min-w-[96px] bg-transparent px-3 text-small text-[var(--text-primary)] outline-none focus:bg-[var(--bg-secondary)] ${align} ${draft && !draft.valid ? "text-[var(--accent-red)] underline decoration-dotted" : ""}`}
        />
      </td>
    );
  };

  const rowsShown: ReactNode[] = [];
  for (let row = start; row < end; row++) {
    const page = loaded[Math.floor(row / SHEET_PAGE_SIZE)];
    const at = row % SHEET_PAGE_SIZE;
    const values = page?.rows[at];
    const rowId = page?.row_ids[at] ?? -1 - row;
    rowsShown.push(
      <tr key={values ? rowId : `pending-${row}`}>
        <td className="sticky left-0 z-[1] h-9 w-14 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 text-right text-caption tabular-nums text-[var(--text-muted)]">
          {row + 1}
        </td>
        {columns.map((column, c) =>
          cell(rowId, row, column, c, values?.[column.index] ?? null, page?.styles?.[at]?.[column.name]),
        )}
      </tr>,
    );
  }

  let body: ReactNode;
  if (!sheet) {
    body = (
      <p className="flex flex-1 items-center justify-center text-body text-[var(--text-secondary)]">
        {t("dataroom.sheetGrid.failed", "Couldn't load this spreadsheet. Try again.")}
      </p>
    );
  } else if (sheet.skipped_reason) {
    body = (
      <p className="flex flex-1 items-center justify-center text-body text-[var(--text-secondary)]">
        {t("dataroom.sheetGrid.skipped", {
          reason: sheet.skipped_reason,
          defaultValue: "This sheet wasn't read: {{reason}}.",
        })}
      </p>
    );
  } else if (failedKey === key && total === null) {
    body = (
      <p className="flex flex-1 items-center justify-center text-body text-[var(--text-secondary)]">
        {t("dataroom.sheetGrid.failed", "Couldn't load this spreadsheet. Try again.")}
      </p>
    );
  } else if (total === null) {
    body = (
      <div className="flex flex-1 items-center justify-center">
        <Loader2
          className="size-6 animate-spin text-[var(--text-secondary)]"
          aria-label={t("dataroom.sheetGrid.loading", "Loading sheet")}
        />
      </div>
    );
  } else {
    body = (
      <div
        ref={scrollRef}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="min-h-0 flex-1 overflow-auto border-t border-solid border-[var(--border-subtle)]"
      >
        <table className="w-max min-w-full border-separate border-spacing-0">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 top-0 z-20 w-14 min-w-14 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
              >
                <span className="sr-only">{t("dataroom.sheetGrid.rowNumber", "Row")}</span>
              </th>
              {columns.map((column, c) => (
                <th
                  key={column.name}
                  scope="col"
                  aria-sort={ariaSort(sort, column.name)}
                  className={`sticky top-0 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-0 text-left text-small font-medium text-[var(--text-secondary)] ${c === 0 ? "left-14 z-20 border-r" : "z-10"}`}
                >
                  <button
                    type="button"
                    disabled={dirty}
                    title={column.type.toLowerCase()}
                    onClick={() => sortBy(column.name)}
                    className={`group/sort flex h-10 w-full cursor-pointer items-center gap-1.5 whitespace-nowrap px-3 hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-default ${numeric(column.type) ? "justify-end" : ""}`}
                  >
                    {column.name}
                    {column.filled_down ? (
                      <span className="text-caption font-normal text-[var(--text-muted)]">
                        {t("dataroom.sheetGrid.filledDown", "copied from above")}
                      </span>
                    ) : null}
                    <SortGlyph active={sort?.key === column.name} dir={sort?.dir ?? "asc"} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {start > 0 ? <tr aria-hidden style={{ height: start * SHEET_ROW_HEIGHT }} /> : null}
            {rowsShown}
            {end < count ? (
              <tr aria-hidden style={{ height: (count - end) * SHEET_ROW_HEIGHT }} />
            ) : null}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight" || (e.key === "Escape" && dirty)) {
          e.stopPropagation();
        }
      }}
    >
      <div role="tablist" className="flex shrink-0 gap-1 overflow-x-auto px-5 pb-3 pt-4">
        {list.sheets.map((candidate) => (
          <button
            key={candidate.number}
            type="button"
            role="tab"
            aria-selected={candidate.number === number}
            title={candidate.skipped_reason ?? undefined}
            disabled={dirty}
            onClick={() => {
              setNumber(candidate.number);
              setSort(null);
            }}
            className={`flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-small transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed ${candidate.number === number ? "bg-[var(--bg-tertiary)] font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"} ${candidate.skipped_reason ? "opacity-40" : ""}`}
          >
            <span>{candidate.name}</span>
            <span className="text-caption font-normal tabular-nums text-[var(--text-muted)]">
              {candidate.skipped_reason ?? formatter.format(candidate.row_count)}
            </span>
          </button>
        ))}
      </div>
      {firstLoaded?.notes?.length ? (
        <div className="shrink-0 space-y-1 px-5 pb-3 text-small text-[var(--text-secondary)]">
          {firstLoaded.notes.map((note, i) => (
            <p key={i} className="whitespace-pre-wrap">
              {note}
            </p>
          ))}
        </div>
      ) : null}
      {sheet && !sheet.skipped_reason ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3 px-5 pb-4">
          <div className="w-full max-w-[260px]">
            <Input
              size="sm"
              type="search"
              value={filter}
              disabled={dirty}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t("dataroom.sheetGrid.filter", "Filter rows")}
              aria-label={t("dataroom.sheetGrid.filter", "Filter rows")}
            />
          </div>
          {sheet.header_row !== null ? (
            <span className="text-small text-[var(--text-muted)]">
              {t("dataroom.sheetGrid.headerRow", {
                row: sheet.header_row,
                defaultValue: "Header from row {{row}}",
              })}
            </span>
          ) : null}
          <span className="min-w-0 flex-1" />
          {list.can_edit && !initialEditing ? (
            <Button
              variant="outline"
              size="sm"
              aria-pressed={editing}
              disabled={editing && dirty}
              onClick={() => setEditing(!editing)}
            >
              {t("dataroom.sheetGrid.edit", "Edit")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {body}
      <div className="flex min-h-[52px] shrink-0 flex-wrap items-center gap-3 border-t border-solid border-[var(--border-subtle)] px-5 py-2.5">
        <span className="text-small tabular-nums text-[var(--text-muted)]">
          {total === null
            ? null
            : query
              ? t("dataroom.sheetGrid.matches", {
                  count: total,
                  defaultValue: "{{count}} matching rows",
                })
              : t("dataroom.sheetGrid.rows", { count: total, defaultValue: "{{count}} rows" })}
        </span>
        <span className="min-w-0 flex-1 truncate">
          {error || (editing && (tooMany || rowIdsMissing)) ? (
            <span role="alert" className="text-small text-[var(--accent-red)]">
              {error ??
                (rowIdsMissing
                  ? t(
                      "dataroom.sheetGrid.noRowIds",
                      "This page can't be edited right now. Reload the sheet.",
                    )
                  : t(
                      "dataroom.sheetGrid.tooMany",
                      "Save at most 5,000 changed cells at a time.",
                    ))}
            </span>
          ) : picked ? (
            <span className="select-text text-small text-[var(--text-primary)]" title={picked.text}>
              <span className="text-[var(--text-muted)]">{picked.column}: </span>
              {picked.text}
            </span>
          ) : null}
        </span>
        {stale ? (
          <Button variant="outline" size="sm" onClick={reload}>
            {t("dataroom.documentText.reload", "Reload")}
          </Button>
        ) : null}
        {canEdit && sheet && !sheet.skipped_reason ? (
          <>
            <Button variant="outline" size="sm" disabled={!dirty} onClick={reset}>
              {t("dataroom.documentText.discard", "Discard changes")}
            </Button>
            <Button size="sm" disabled={!dirty || invalid || tooMany} onClick={() => void save()}>
              {t("dataroom.documentText.save", "Save")}
            </Button>
          </>
        ) : null}
      </div>
    </div>
  );
}
