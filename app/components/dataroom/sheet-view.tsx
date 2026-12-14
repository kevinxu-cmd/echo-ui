import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ArrowLeft, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SheetGrid } from "~/components/dataroom/sheet-grid";
import { TableRulesPanel } from "~/components/dataroom/table-rules";
import { Button } from "~/components/ui/atoms/button";
import { Input } from "~/components/ui/atoms/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/molecules/popover";
import type {
  DocumentSheet,
  DocumentSheetImage,
  DocumentSheetList,
  SheetImageStyle,
  SheetRegion,
} from "~/lib/document-images";
import { isImeComposing } from "~/lib/keyboard";

const WINDOW_ROWS = 200;
const OVERSCAN_ROWS = 10;
const OVERSCAN_COLS = 2;
const GUTTER = 48;
const HEAD = 24;
const OVERFLOW_COLS = 20;
const MAX_COL = 16385;
const FIND_DELAY_MS = 300;
const FALLBACK_VIEW = { width: 960, height: 640 };
const NO_CELLS: readonly [number, string][] = [];
const LINES: Record<string, string> = {
  thin: "1px solid",
  medium: "2px solid",
  thick: "3px solid",
  dashed: "1px dashed",
  dotted: "1px dotted",
  double: "3px double",
};

type Meta = Omit<DocumentSheetImage, "cells" | "matches" | "start">;
type Cell = { text: string; style: SheetImageStyle };
type Merge = [number, number, number, number];

export function sourceSheets(sheets: DocumentSheet[]): DocumentSheet[][] {
  const groups: DocumentSheet[][] = [];
  for (const sheet of sheets) {
    const last = groups[groups.length - 1];
    if (sheet.block > 1 && last) last.push(sheet);
    else groups.push([sheet]);
  }
  return groups;
}

export function borderLine(line: string | undefined): string | undefined {
  const [kind, color] = (line ?? "").split(" ");
  const base = LINES[kind ?? ""];
  if (!base) return undefined;
  return `${base} ${color ? `#${color}` : "var(--text-primary)"}`;
}

export function citedCells(
  tables: readonly SheetRegion[],
  number: number | null,
  cells: readonly [number, string][],
): [number, number][] {
  const region = tables.find((table) => table.number === number);
  if (!region) return [];
  return cells.flatMap(([rowId, column]): [number, number][] => {
    const run = region.row_map.find(
      ([first, , length]) => rowId >= first && rowId < first + length,
    );
    const col = region.source_columns[column];
    return run && col !== undefined ? [[run[1] + rowId - run[0], col]] : [];
  });
}

export function columnLetter(n: number): string {
  let out = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) {
    out = String.fromCharCode(65 + ((k - 1) % 26)) + out;
  }
  return out;
}

function sums(count: number, size: (index: number) => number): Float64Array {
  const out = new Float64Array(count + 1);
  for (let i = 1; i <= count; i++) out[i] = out[i - 1]! + size(i);
  return out;
}

function indexAt(offsets: Float64Array, at: number): number {
  let low = 0;
  let high = offsets.length - 2;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (offsets[mid]! <= at) low = mid;
    else high = mid - 1;
  }
  return low + 1;
}

const cellKey = (r: number, c: number) => r * MAX_COL + c;

export function SheetView({
  documentId,
  list,
  initialSheet = null,
  highlightCells = NO_CELLS,
  onList,
  onReload,
}: {
  documentId: string;
  list: DocumentSheetList;
  initialSheet?: number | null;
  highlightCells?: readonly [number, string][];
  onList: (list: DocumentSheetList) => void;
  onReload: () => void;
}) {
  const { t } = useTranslation("common");
  const groups = useMemo(() => sourceSheets(list.sheets), [list.sheets]);
  const [tab, setTab] = useState(
    () =>
      (groups.find((group) =>
        group.some((sheet) => sheet.number === initialSheet),
      ) ??
        groups.find((group) => group.some((sheet) => !sheet.skipped_reason)) ??
        groups[0])?.[0]?.number ?? 1,
  );
  const [editing, setEditing] = useState<number | null>(null);
  const [noImage, setNoImage] = useState(false);
  const group =
    groups.find((candidate) => candidate[0]!.number === tab) ?? groups[0] ?? [];

  if (noImage) {
    return (
      <SheetGrid
        documentId={documentId}
        list={list}
        initialSheet={initialSheet}
        highlightCells={highlightCells}
        onList={onList}
        onReload={onReload}
      />
    );
  }

  if (editing !== null) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 px-5 pt-4">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditing(null)}
          >
            <ArrowLeft className="size-4" strokeWidth={2} aria-hidden />
            {t("dataroom.sheetView.back", "Back to sheet")}
          </Button>
        </div>
        <SheetGrid
          key={editing}
          documentId={documentId}
          list={{
            ...list,
            sheets: list.sheets.filter((sheet) => sheet.number === editing),
          }}
          initialSheet={editing}
          initialEditing={list.can_edit}
          onList={onList}
          onReload={onReload}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="tablist"
        className="flex shrink-0 gap-1 overflow-x-auto px-5 pb-3 pt-4"
      >
        {groups.map((candidate) => {
          const first = candidate[0]!;
          const skipped = candidate.every((sheet) => sheet.skipped_reason);
          return (
            <button
              key={first.number}
              type="button"
              role="tab"
              aria-selected={first.number === tab}
              title={skipped ? (first.skipped_reason ?? undefined) : undefined}
              onClick={() => setTab(first.number)}
              className={`flex shrink-0 cursor-pointer items-center rounded-[8px] px-3 py-1.5 text-small transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${first.number === tab ? "bg-[var(--bg-tertiary)] font-medium text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)]"} ${skipped ? "opacity-40" : ""}`}
            >
              {first.name}
            </button>
          );
        })}
      </div>
      <SheetCanvas
        key={tab}
        documentId={documentId}
        number={tab}
        list={{ ...list, sheets: group }}
        cited={
          group.some((sheet) => sheet.number === initialSheet)
            ? initialSheet
            : null
        }
        highlightCells={highlightCells}
        onEdit={setEditing}
        onMissing={() => setNoImage(true)}
      />
    </div>
  );
}

function SheetCanvas({
  documentId,
  number,
  list,
  cited,
  highlightCells,
  onEdit,
  onMissing,
}: {
  documentId: string;
  number: number;
  list: DocumentSheetList;
  cited: number | null;
  highlightCells: readonly [number, string][];
  onEdit: (number: number) => void;
  onMissing: () => void;
}) {
  const { t } = useTranslation("common");
  const scrollRef = useRef<HTMLDivElement>(null);
  const requested = useRef(new Set<number>());
  const scrolledTo = useRef(false);
  const [meta, setMeta] = useState<Meta | "missing" | "error" | null>(null);
  const [windows, setWindows] = useState<
    Record<number, DocumentSheetImage["cells"]>
  >({});
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const [view, setView] = useState(FALLBACK_VIEW);
  const [find, setFind] = useState("");
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<[number, number][]>([]);
  const [matchAt, setMatchAt] = useState(0);
  const [picked, setPicked] = useState<{ ref: string; text: string } | null>(
    null,
  );
  const ready = meta !== null && typeof meta === "object" ? meta : null;

  const load = useCallback(
    async (index: number) => {
      if (requested.current.has(index)) return;
      requested.current.add(index);
      try {
        const params = new URLSearchParams({
          image: String(number),
          start: String(index * WINDOW_ROWS + 1),
          limit: String(WINDOW_ROWS),
        });
        const response = await fetch(
          `/api/document-sheets/${encodeURIComponent(documentId)}?${params.toString()}`,
        );
        if (!response.ok) throw new Error(String(response.status));
        const body = (await response.json()) as DocumentSheetImage;
        if (!body.available) {
          setMeta("missing");
          return;
        }
        setMeta((current) =>
          current !== null && typeof current === "object" ? current : body,
        );
        setWindows((current) => ({ ...current, [index]: body.cells }));
      } catch {
        requested.current.delete(index);
        setMeta((current) => current ?? "error");
      }
    },
    [documentId, number],
  );

  const target = useMemo(
    () =>
      ready
        ? (citedCells(ready.tables, cited, highlightCells)[0] ?? null)
        : null,
    [ready, cited, highlightCells],
  );

  useEffect(() => {
    void load(0);
  }, [load]);

  useLayoutEffect(() => {
    const element = scrollRef.current;
    if (!element) return;
    const measure = () =>
      setView({
        width: element.clientWidth || FALLBACK_VIEW.width,
        height: element.clientHeight || FALLBACK_VIEW.height,
      });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ready]);

  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(find.trim()), FIND_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [find]);

  const grid = useMemo(() => {
    if (!ready) return null;
    const hiddenRows = new Set(ready.hidden_rows);
    const hiddenCols = new Set(ready.hidden_cols);
    const rows = Math.max(ready.rows, 1);
    const cols = Math.max(ready.cols, 1);
    const rowY = sums(rows, (r) =>
      hiddenRows.has(r) ? 0 : (ready.heights[r] ?? ready.default_height),
    );
    const colX = sums(cols, (c) =>
      hiddenCols.has(c) ? 0 : (ready.widths[c] ?? ready.default_width),
    );
    const anchors = new Map<number, Merge>();
    const covered = new Set<number>();
    for (const merge of ready.merges) {
      anchors.set(cellKey(merge[0], merge[1]), merge);
      for (let r = merge[0]; r <= merge[2]; r++) {
        for (let c = merge[1]; c <= merge[3]; c++) covered.add(cellKey(r, c));
      }
    }
    const [fr, fc] = ready.freeze ?? [0, 0];
    return {
      rows,
      cols,
      rowY,
      colX,
      anchors,
      covered,
      fr: Math.min(fr, rows),
      fc: Math.min(fc, cols),
    };
  }, [ready]);

  const cells = useMemo(() => {
    const map = new Map<number, Cell>();
    if (!ready) return map;
    for (const window of Object.values(windows)) {
      for (const [r, c, text, style] of window) {
        map.set(cellKey(r, c), { text, style: ready.styles[style] ?? {} });
      }
    }
    return map;
  }, [ready, windows]);

  const scrollToCell = useCallback(
    (r: number, c: number) => {
      const element = scrollRef.current;
      if (!element || !grid) return;
      element.scrollTop = Math.max(
        0,
        grid.rowY[r - 1]! - element.clientHeight / 3,
      );
      element.scrollLeft = Math.max(
        0,
        grid.colX[c - 1]! - element.clientWidth / 3,
      );
      setScroll({ top: element.scrollTop, left: element.scrollLeft });
    },
    [grid],
  );

  useLayoutEffect(() => {
    if (!target || !grid || scrolledTo.current) return;
    scrolledTo.current = true;
    scrollToCell(target[0], target[1]);
  }, [target, grid, scrollToCell]);

  useEffect(() => {
    if (!query || !ready) {
      setMatches([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const params = new URLSearchParams({
        image: String(number),
        start: "1",
        limit: "1",
        q: query,
      });
      try {
        const response = await fetch(
          `/api/document-sheets/${encodeURIComponent(documentId)}?${params.toString()}`,
        );
        const body = response.ok
          ? ((await response.json()) as DocumentSheetImage)
          : null;
        if (cancelled) return;
        const found = body?.matches ?? [];
        setMatches(found);
        setMatchAt(0);
        if (found[0]) scrollToCell(found[0][0], found[0][1]);
      } catch {
        if (!cancelled) setMatches([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [query, ready, documentId, number, scrollToCell]);

  const r0 = grid
    ? Math.max(
        1,
        indexAt(grid.rowY, Math.max(0, scroll.top - HEAD)) - OVERSCAN_ROWS,
      )
    : 1;
  const r1 = grid
    ? Math.min(
        grid.rows,
        indexAt(grid.rowY, scroll.top + view.height) + OVERSCAN_ROWS,
      )
    : 0;
  const c0 = grid
    ? Math.max(
        1,
        indexAt(grid.colX, Math.max(0, scroll.left - GUTTER)) - OVERSCAN_COLS,
      )
    : 1;
  const c1 = grid
    ? Math.min(
        grid.cols,
        indexAt(grid.colX, scroll.left + view.width) + OVERSCAN_COLS,
      )
    : 0;

  useEffect(() => {
    if (!grid) return;
    for (
      let index = Math.floor((r0 - 1) / WINDOW_ROWS);
      index <= Math.floor((r1 - 1) / WINDOW_ROWS);
      index++
    ) {
      void load(index);
    }
  }, [grid, r0, r1, load]);

  const skipped = list.sheets.find(
    (sheet) => sheet.skipped_reason,
  )?.skipped_reason;
  useEffect(() => {
    if (meta === "missing" && !skipped) onMissing();
  }, [meta, skipped, onMissing]);

  if (meta === "missing" && skipped) {
    return (
      <p className="flex flex-1 items-center justify-center text-body text-[var(--text-secondary)]">
        {t("dataroom.sheetGrid.skipped", {
          reason: skipped,
          defaultValue: "This sheet wasn't read: {{reason}}.",
        })}
      </p>
    );
  }
  if (meta === "error") {
    return (
      <p className="flex flex-1 items-center justify-center text-body text-[var(--text-secondary)]">
        {t(
          "dataroom.sheetGrid.failed",
          "Couldn't load this spreadsheet. Try again.",
        )}
      </p>
    );
  }
  if (!ready || !grid) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Loader2
          className="size-6 animate-spin text-[var(--text-secondary)]"
          aria-label={t("dataroom.sheetGrid.loading", "Loading sheet")}
        />
      </div>
    );
  }

  const { rowY, colX, anchors, covered, fr, fc } = grid;
  const frozenH = rowY[fr]!;
  const frozenW = colX[fc]!;
  const totalW = colX[grid.cols]!;
  const totalH = rowY[grid.rows]!;
  const topOf = (r: number) =>
    r <= fr ? HEAD + rowY[r - 1]! : rowY[r - 1]! - frozenH;
  const leftOf = (c: number) => GUTTER + colX[c - 1]!;
  const rect = (r: number, c: number) => {
    const merge = anchors.get(cellKey(r, c));
    const [r2, c2] = merge ? [merge[2], merge[3]] : [r, c];
    return {
      left: leftOf(c),
      top: topOf(r),
      width: colX[c2]! - colX[c - 1]!,
      height: rowY[r2]! - rowY[r - 1]!,
    };
  };
  const bodyRect = (r: number, c: number) => ({
    ...rect(r, c),
    top: rowY[r - 1]! - frozenH,
  });
  const hasText = (r: number, c: number) =>
    Boolean(cells.get(cellKey(r, c))?.text.trim());
  const lit = new Set(
    citedCells(ready.tables, cited, highlightCells).map(([r, c]) =>
      cellKey(r, c),
    ),
  );
  const current = matches[matchAt];

  const cellBox = (r: number, c: number): ReactNode => {
    const key = cellKey(r, c);
    const merge = anchors.get(key);
    if (covered.has(key) && !merge) return null;
    const cell = cells.get(key);
    if (!cell && !merge) return null;
    const box = rect(r, c);
    if (box.width === 0 || box.height === 0) return null;
    const style = cell?.style ?? {};
    const text = cell?.text ?? "";
    const align = style.align ?? "left";
    let before = 0;
    let after = 0;
    if (text && !merge && !style.wrap && align !== "justify") {
      let start = c;
      let end = c;
      while (
        align !== "right" &&
        end < Math.min(grid.cols, c + OVERFLOW_COLS) &&
        !hasText(r, end + 1) &&
        !covered.has(cellKey(r, end + 1))
      ) {
        end++;
      }
      while (
        align !== "left" &&
        start > Math.max(1, c - OVERFLOW_COLS) &&
        !hasText(r, start - 1) &&
        !covered.has(cellKey(r, start - 1))
      ) {
        start--;
      }
      before = colX[c - 1]! - colX[start - 1]!;
      after = colX[end]! - colX[c]!;
    }
    const edge = merge
      ? {
          ...style,
          border_right:
            cells.get(cellKey(r, merge[3]))?.style.border_right ??
            style.border_right,
          border_bottom:
            cells.get(cellKey(merge[2], c))?.style.border_bottom ??
            style.border_bottom,
        }
      : style;
    const borders = {
      borderTop: borderLine(edge.border_top),
      borderRight: borderLine(edge.border_right),
      borderBottom: borderLine(edge.border_bottom),
      borderLeft: borderLine(edge.border_left),
    };
    const bordered = Object.values(borders).some(Boolean);
    return (
      <div
        key={key}
        data-cell={`${r}:${c}`}
        onClick={() => setPicked({ ref: `${columnLetter(c)}${r}`, text })}
        onDoubleClick={() => {
          const table = ready.tables.find((t) => inRegion(t, r, c));
          if (table) onEdit(table.number);
        }}
        className="absolute"
        style={{
          ...box,
          zIndex: text || bordered ? 1 : 0,
          backgroundColor: style.fill
            ? `#${style.fill}`
            : merge
              ? "var(--bg-primary)"
              : undefined,
        }}
      >
        {text ? (
          <div
            className={`absolute inset-y-0 flex overflow-hidden px-1 text-small leading-tight ${style.wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre pb-0.5"}`}
            style={{
              left: -before,
              width: before + box.width + after,
              paddingLeft:
                align === "center"
                  ? 4 + Math.max(0, before - after)
                  : undefined,
              paddingRight:
                align === "center"
                  ? 4 + Math.max(0, after - before)
                  : undefined,
              alignItems:
                style.valign === "top"
                  ? "flex-start"
                  : style.valign === "center"
                    ? "safe center"
                    : "safe flex-end",
              fontSize: style.size
                ? `calc(var(--text-small) * ${style.size})`
                : undefined,
              justifyContent:
                align === "center"
                  ? "center"
                  : align === "right"
                    ? "flex-end"
                    : "flex-start",
              textAlign:
                style.align === "justify" ? "justify" : (style.align ?? "left"),
              color: style.color ? `#${style.color}` : "var(--text-primary)",
              fontWeight: style.bold ? 600 : undefined,
              fontStyle: style.italic ? "italic" : undefined,
              textDecoration: style.strike ? "line-through" : undefined,
            }}
          >
            {text}
          </div>
        ) : null}
        {bordered ? (
          <div
            aria-hidden
            data-border
            className="pointer-events-none absolute -left-px -top-px bottom-0 right-0"
            style={borders}
          />
        ) : null}
      </div>
    );
  };

  const range = (from: number, to: number) =>
    Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  const frozenRows = range(1, fr);
  const frozenCols = range(1, fc);
  const rowStart = Math.max(r0, fr + 1);
  const colStart = Math.max(c0, fc + 1);
  const bodyRows = range(rowStart, r1);
  const bodyCols = range(colStart, c1);
  const merged = ready.merges
    .filter(
      (m) =>
        (m[0] < rowStart || m[1] < colStart) &&
        m[0] > fr &&
        m[1] > fc &&
        m[2] >= rowStart &&
        m[3] >= colStart &&
        m[0] <= r1 &&
        m[1] <= c1,
    )
    .map((m) => cellBox(m[0], m[1]));
  const overlay = (
    name: string,
    r: number,
    c: number,
    className: string,
    attrs: Record<string, unknown> = {},
  ) => {
    const box = bodyRect(r, c);
    return (
      <div
        key={`${name}-${cellKey(r, c)}`}
        aria-hidden
        className={`pointer-events-none absolute z-[2] ${className}`}
        style={box}
        {...attrs}
      />
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 px-5 pb-3">
        <div className="w-full max-w-[260px]">
          <Input
            size="sm"
            type="search"
            value={find}
            onChange={(e) => setFind(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || isImeComposing(e) || matches.length === 0) return;
              const next =
                (matchAt + (e.shiftKey ? matches.length - 1 : 1)) %
                matches.length;
              setMatchAt(next);
              scrollToCell(matches[next]![0], matches[next]![1]);
            }}
            placeholder={t("dataroom.sheetView.find", "Find in sheet")}
            aria-label={t("dataroom.sheetView.find", "Find in sheet")}
          />
        </div>
        {query ? (
          <span className="text-small tabular-nums text-[var(--text-muted)]">
            {matches.length === 0
              ? t("dataroom.sheetView.noMatches", "No matches")
              : t("dataroom.sheetView.match", {
                  at: matchAt + 1,
                  count: matches.length,
                  defaultValue: "{{at}} of {{count}}",
                })}
          </span>
        ) : null}
        {matches.length > 1
          ? ([-1, 1] as const).map((step) => (
              <Button
                key={step}
                variant="secondary"
                size="xs"
                aria-label={
                  step < 0
                    ? t("dataroom.sheetView.previous", "Previous match")
                    : t("dataroom.sheetView.next", "Next match")
                }
                onClick={() => {
                  const next =
                    (matchAt + step + matches.length) % matches.length;
                  setMatchAt(next);
                  scrollToCell(matches[next]![0], matches[next]![1]);
                }}
              >
                {step < 0 ? (
                  <ChevronUp className="size-4" strokeWidth={2} aria-hidden />
                ) : (
                  <ChevronDown className="size-4" strokeWidth={2} aria-hidden />
                )}
              </Button>
            ))
          : null}
        {list.can_edit ? (
          <div className="ml-auto flex flex-wrap gap-2">
            {ready.tables.map((table) => (
              <Button
                key={table.number}
                variant="outline"
                size="sm"
                onClick={() => onEdit(table.number)}
              >
                {ready.tables.length === 1
                  ? t("dataroom.sheetView.editTable", "Edit table")
                  : t("dataroom.sheetView.editNamedTable", {
                      name: table.name,
                      defaultValue: "Edit {{name}}",
                    })}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      <div
        ref={scrollRef}
        onScroll={(e) =>
          setScroll({
            top: e.currentTarget.scrollTop,
            left: e.currentTarget.scrollLeft,
          })
        }
        className="relative min-h-0 flex-1 overflow-auto border-t border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)]"
      >
        <div
          className="relative"
          style={{ width: GUTTER + totalW, height: HEAD + totalH }}
        >
          <div
            className="sticky top-0 z-30"
            style={{ width: GUTTER + totalW, height: HEAD + frozenH }}
          >
            <div
              className="absolute inset-x-0 top-0 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
              style={{ height: HEAD }}
            />
            {fr > 0 ? (
              <div
                className="absolute inset-x-0 border-b-2 border-solid border-[var(--border-default)] bg-[var(--bg-primary)]"
                style={{ top: HEAD, height: frozenH }}
              />
            ) : null}
            {bodyCols.map((c) => (
              <div
                key={`h-${c}`}
                className="absolute top-0 flex items-center justify-center border-r border-solid border-[var(--border-subtle)] text-caption text-[var(--text-muted)]"
                style={{
                  left: leftOf(c),
                  width: colX[c]! - colX[c - 1]!,
                  height: HEAD,
                }}
              >
                {columnLetter(c)}
              </div>
            ))}
            {frozenRows.flatMap((r) => bodyCols.map((c) => cellBox(r, c)))}
            <div
              className="sticky left-0 z-10"
              style={{ width: GUTTER + frozenW, height: HEAD + frozenH }}
            >
              <div
                className="absolute inset-0 border-b border-r border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
                style={{ width: GUTTER, height: HEAD }}
              />
              {fc > 0 ? (
                <div
                  className="absolute border-r-2 border-solid border-[var(--border-default)] bg-[var(--bg-primary)]"
                  style={{
                    left: GUTTER,
                    top: HEAD,
                    width: frozenW,
                    height: frozenH,
                  }}
                />
              ) : null}
              {frozenCols.map((c) => (
                <div
                  key={`h-${c}`}
                  className="absolute top-0 flex items-center justify-center border-r border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] text-caption text-[var(--text-muted)]"
                  style={{
                    left: leftOf(c),
                    width: colX[c]! - colX[c - 1]!,
                    height: HEAD,
                  }}
                >
                  {columnLetter(c)}
                </div>
              ))}
              {frozenRows.map((r) => (
                <div
                  key={`n-${r}`}
                  className="absolute left-0 flex items-center justify-end border-b border-r border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] pr-2 text-caption tabular-nums text-[var(--text-muted)]"
                  style={{
                    top: topOf(r),
                    width: GUTTER,
                    height: rowY[r]! - rowY[r - 1]!,
                  }}
                >
                  {r}
                </div>
              ))}
              {frozenRows.flatMap((r) => frozenCols.map((c) => cellBox(r, c)))}
            </div>
          </div>
          <div
            className="relative"
            style={{ width: GUTTER + totalW, height: totalH - frozenH }}
          >
            {bodyRows.map((r) => (
              <div
                key={`gr-${r}`}
                aria-hidden
                className="absolute h-px bg-[var(--border-subtle)]"
                style={{
                  left: GUTTER,
                  top: rowY[r]! - frozenH - 1,
                  width: totalW,
                }}
              />
            ))}
            {bodyCols.map((c) => (
              <div
                key={`gc-${c}`}
                aria-hidden
                className="absolute w-px bg-[var(--border-subtle)]"
                style={{
                  left: GUTTER + colX[c]! - 1,
                  top: Math.max(0, rowY[r0 - 1]! - frozenH),
                  height: rowY[r1]! - rowY[r0 - 1]!,
                }}
              />
            ))}
            {merged}
            {bodyRows.flatMap((r) => bodyCols.map((c) => cellBox(r, c)))}
            {[...lit].map((key) =>
              overlay(
                "cited",
                Math.floor(key / MAX_COL),
                key % MAX_COL,
                "bg-[color-mix(in_srgb,var(--accent-yellow-tint)_25%,transparent)] shadow-[inset_0_0_0_2px_var(--accent-orange)]",
                { "data-cited": true },
              ),
            )}
            {current
              ? overlay(
                  "match",
                  current[0],
                  current[1],
                  "shadow-[inset_0_0_0_2px_var(--accent-blue)]",
                )
              : null}
            {ready.tables.map((table) => (
              <TableRegion
                key={table.number}
                documentId={documentId}
                table={table}
                box={regionBox(table, bodyRect)}
                canEdit={list.can_edit}
                onEdit={onEdit}
              />
            ))}
            <div
              className="sticky left-0 z-20 h-full"
              style={{ width: GUTTER + frozenW }}
            >
              <div
                className="absolute inset-y-0 left-0 border-r border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
                style={{ width: GUTTER }}
              />
              {fc > 0 ? (
                <div
                  className="absolute inset-y-0 border-r-2 border-solid border-[var(--border-default)] bg-[var(--bg-primary)]"
                  style={{ left: GUTTER, width: frozenW }}
                />
              ) : null}
              {bodyRows.map((r) => (
                <div
                  key={`n-${r}`}
                  className="absolute left-0 flex items-center justify-end border-b border-solid border-[var(--border-subtle)] pr-2 text-caption tabular-nums text-[var(--text-muted)]"
                  style={{
                    top: topOf(r),
                    width: GUTTER,
                    height: rowY[r]! - rowY[r - 1]!,
                  }}
                >
                  {rowY[r]! > rowY[r - 1]! ? r : null}
                </div>
              ))}
              {bodyRows.flatMap((r) => frozenCols.map((c) => cellBox(r, c)))}
            </div>
          </div>
        </div>
      </div>
      <div className="flex min-h-[44px] shrink-0 items-center gap-3 border-t border-solid border-[var(--border-subtle)] px-5 py-2">
        {picked ? (
          <span
            className="min-w-0 flex-1 truncate select-text text-small text-[var(--text-primary)]"
            title={picked.text}
          >
            <span className="text-[var(--text-muted)]">{picked.ref}: </span>
            {picked.text}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function inRegion(table: SheetRegion, r: number, c: number) {
  const top = table.header?.[0] ?? table.data?.[0] ?? 1;
  const bottom = table.data?.[1] ?? table.header?.[1] ?? top;
  return r >= top && r <= bottom && c >= table.cols[0] && c <= table.cols[1];
}

function regionBox(
  table: SheetRegion,
  rect: (
    r: number,
    c: number,
  ) => { left: number; top: number; width: number; height: number },
) {
  const top = table.header?.[0] ?? table.data?.[0] ?? 1;
  const bottom = table.data?.[1] ?? table.header?.[1] ?? top;
  const start = rect(top, table.cols[0]);
  const end = rect(bottom, table.cols[1]);
  return {
    left: start.left,
    top: start.top,
    width: end.left + end.width - start.left,
    height: end.top + end.height - start.top,
  };
}

function TableRegion({
  documentId,
  table,
  box,
  canEdit,
  onEdit,
}: {
  documentId: string;
  table: SheetRegion;
  box: { left: number; top: number; width: number; height: number };
  canEdit: boolean;
  onEdit: (number: number) => void;
}) {
  const { t } = useTranslation("common");
  const columns = table.columns.filter((column) => !column.derived);
  return (
    <>
      <div
        aria-hidden
        className="pointer-events-none absolute z-[3] rounded-[2px] border border-solid border-[color-mix(in_srgb,var(--accent-blue)_55%,transparent)]"
        style={box}
      />
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            className="absolute z-[4] max-w-[240px] cursor-pointer truncate rounded-[4px] bg-[var(--accent-blue-tint)] px-1.5 text-caption leading-[18px] text-[var(--accent-blue)] opacity-70 transition-opacity duration-fast hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
            style={{ left: box.left, top: Math.max(0, box.top - 18) }}
          >
            {table.name}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="z-[120] w-[300px]">
          <p className="mb-2 truncate text-small font-medium text-[var(--text-primary)]">
            {table.name}
          </p>
          <ul className="max-h-56 space-y-0.5 overflow-auto">
            {columns.map((column) => (
              <li
                key={column.name}
                className="flex items-baseline gap-2 text-small"
              >
                <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]">
                  {column.name}
                </span>
                <span className="shrink-0 text-caption text-[var(--text-muted)]">
                  {column.type.toLowerCase()}
                </span>
              </li>
            ))}
          </ul>
          {table.table_name ? (
            <TableRulesPanel
              documentId={documentId}
              number={table.number}
              canEdit={canEdit}
            />
          ) : null}
          <Button
            className="mt-3"
            variant="outline"
            size="sm"
            onClick={() => onEdit(table.number)}
          >
            {canEdit
              ? t("dataroom.sheetView.editTable", "Edit table")
              : t("dataroom.sheetView.openTable", "Open table")}
          </Button>
        </PopoverContent>
      </Popover>
    </>
  );
}
