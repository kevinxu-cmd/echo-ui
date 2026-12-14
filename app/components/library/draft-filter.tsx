import { useCallback } from "react";
import { GitBranch, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

export const DRAFT_FILTER_PARAM = "draft";

/**
 * "Show only these" from a version list: the library narrowed to one draft's
 * publishes. A filter the person turns on, kept in the URL so it can be shared
 * and undone with Back; nothing is hidden by default.
 */
export function useDraftFilter(): [string | null, (draftId: string | null) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const draftId = searchParams.get(DRAFT_FILTER_PARAM);
  const setDraftId = useCallback(
    (next: string | null) => {
      setSearchParams(
        (prev) => {
          const params = new URLSearchParams(prev);
          if (next) params.set(DRAFT_FILTER_PARAM, next);
          else params.delete(DRAFT_FILTER_PARAM);
          return params;
        },
        { preventScrollReset: true },
      );
    },
    [setSearchParams],
  );
  return [draftId, setDraftId];
}

/** The shelf-header chip that names the filter and clears it. */
export function DraftFilterChip({ draftName, onClear }: { draftName: string; onClear: () => void }) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex h-[22px] items-center gap-1 rounded-[7px] bg-[var(--bg-secondary)] pl-2 pr-0.5 text-caption font-medium text-[var(--text-secondary)] shadow-elevation-0">
      <GitBranch className="size-3 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
      <span className="max-w-[220px] truncate">{t("publishIdentity.fromDraft", "From draft {{name}}", { name: draftName })}</span>
      <button
        type="button"
        onClick={onClear}
        aria-label={t("publishIdentity.clearDraftFilter", "Show everything again")}
        className="inline-flex size-[18px] cursor-pointer items-center justify-center rounded-[5px] text-[var(--text-muted)] transition-colors duration-fast ease-out hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <X className="size-3" strokeWidth={2} aria-hidden />
      </button>
    </span>
  );
}
