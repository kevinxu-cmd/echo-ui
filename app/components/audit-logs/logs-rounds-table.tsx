import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronRight, Download } from "lucide-react";

import { ScrollFade } from "~/components/scroll-fade";
import { Callout } from "~/components/ui/molecules/callout";
import { DataTable, type TableSort } from "~/components/ui/organisms/data-table";
import type { LogRoundSummary } from "~/lib/audit-logs.types";
import {
  DEFAULT_ROUNDS_SORT,
  isRoundsSortKey,
  sortRounds,
  type RoundsSort,
} from "~/utils/audit-logs-rounds-sort";
import { downloadBlob } from "~/lib/download.client";
import { ROUNDS_ROW_MIN_WIDTH_CLASS, useRoundColumns } from "./logs-rounds-columns";
import { buildRoundsCsv } from "./logs-round-export";

function LoadMoreBlock({
  loading,
  error,
  shownCount,
  totalRounds,
  onLoadMore,
}: {
  loading: boolean;
  error: string | null;
  shownCount: number;
  totalRounds: number;
  onLoadMore: () => void;
}) {
  const { t } = useTranslation("common");
  return (
    <div className="flex w-full flex-col">
      <button
        type="button"
        onClick={onLoadMore}
        disabled={loading}
        className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] py-1 text-small font-medium text-[var(--text-secondary)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-default disabled:opacity-70"
      >
        {loading
          ? t("logs.loadingRounds", "Loading rounds...")
          : t("logs.loadMoreRounds", "Load more rounds (showing {{shown}} of {{total}})", { shown: shownCount, total: totalRounds })}
      </button>
      {!loading && error ? (
        <Callout variant="inline" tone="danger" icon={null} className="pt-1 text-center">
          {error}
        </Callout>
      ) : null}
    </div>
  );
}

/**
 * The rounds table on a chat's session view, with columns for #, Prompt, State,
 * Alignment score, Latency, and Time. It is chronological by default, to match
 * the chart; every column sorts the rounds loaded so far; it shares its hover
 * with the chart; and clicking a row opens that round's details. Selected rows
 * can be exported as a CSV file, and while the session has more rounds, a
 * button at the end of the table loads the next page.
 */
export function LogsRoundsTable({
  rounds,
  totalRounds,
  exportName = "rounds",
  selectedRound,
  onSelectRound,
  highlightedRound,
  onHighlightRound,
  hasMore,
  loadingMore,
  loadError,
  onLoadMore,
}: {
  rounds: LogRoundSummary[];
  totalRounds: number;
  exportName?: string;
  selectedRound: number | null;
  onSelectRound: (round: number) => void;
  highlightedRound: number | null;
  onHighlightRound: (round: number | null) => void;
  hasMore: boolean;
  loadingMore: boolean;
  loadError: string | null;
  onLoadMore: () => void;
}) {
  const { t } = useTranslation("common");
  const columns = useRoundColumns();
  const [sort, setSort] = useState<RoundsSort>(DEFAULT_ROUNDS_SORT);
  const [selectedRounds, setSelectedRounds] = useState<Set<string>>(() => new Set());
  const exportSelected = (keys: string[]) => {
    const picked = new Set(keys);
    downloadBlob(
      new Blob([buildRoundsCsv(rounds.filter((r) => picked.has(String(r.round))))], { type: "text/csv;charset=utf-8" }),
      `${exportName}-rounds.csv`,
    );
  };
  const ordered = useMemo(() => sortRounds(rounds, sort), [rounds, sort]);

  const onSortChange = (next: TableSort) => {
    if (!isRoundsSortKey(next.key)) return;
    setSort({ key: next.key, dir: next.dir });
  };

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex h-11 shrink-0 items-center border-b border-solid border-[var(--border-subtle)] px-4">
        <h3 className="text-body font-semibold text-[var(--text-primary)]">
          {t("logs.rounds", "Rounds")}
        </h3>
      </div>
      <ScrollFade className="min-h-0 flex-1 overflow-auto">
        <DataTable<LogRoundSummary>
          rows={ordered}
          rowKey={(r) => String(r.round)}
          columns={columns}
          ariaLabel={t("logs.rounds", "Rounds")}
          rowMinWidthClass={ROUNDS_ROW_MIN_WIDTH_CLASS}
          sort={sort}
          onSortChange={onSortChange}
          activate={{
            kind: "select",
            onSelect: (r) => onSelectRound(r.round),
            ariaLabel: (r) => t("logs.viewRoundDetails", "View round {{n}} details", { n: r.round + 1 }),
          }}
          activeRowKey={selectedRound != null ? String(selectedRound) : null}
          hoveredRowKey={highlightedRound != null ? String(highlightedRound) : null}
          onRowHover={(r) => onHighlightRound(r?.round ?? null)}
          selected={selectedRounds}
          onSelectedChange={setSelectedRounds}
          bulkActions={[
            {
              label: t("logs.exportCsv", "Export CSV"),
              icon: <Download className="size-4" strokeWidth={2} aria-hidden />,
              onAction: exportSelected,
            },
          ]}
          trailing={() => (
            <ChevronRight
              className="size-4 text-[var(--text-muted)] opacity-0 transition-opacity duration-fast ease-out group-hover/row:opacity-100 group-focus-within/row:opacity-100 motion-reduce:transition-none"
              strokeWidth={2}
              aria-hidden
            />
          )}
          footer={
            hasMore ? (
              <LoadMoreBlock
                loading={loadingMore}
                error={loadError}
                shownCount={rounds.length}
                totalRounds={totalRounds}
                onLoadMore={onLoadMore}
              />
            ) : undefined
          }
          empty={{
            title: t("logs.noRoundsInRun", "No rounds in this run."),
            body: t(
              "logs.noRoundsInRunHint",
              "Rounds appear here as the conversation is scored.",
            ),
          }}
        />
      </ScrollFade>
    </div>
  );
}
