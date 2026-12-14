/**
 * The global search overlay. Spec 3.2 (anatomy), 3.4 (row composition) and 3.6
 * (states).
 *
 * Everything the overlay decides - which sections exist, how they are capped,
 * which notice renders, where the caret goes - lives in `search-result-model.ts`
 * and is tested without a DOM. This file is render plus wiring.
 */
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ArrowUpDown,
  BookUser,
  ChevronDown,
  FileText,
  MessagesSquare,
  Pin,
  Play,
  Search,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { RunStatusPill } from "~/components/runs/run-status-pill";
import { ScrollFade } from "~/components/scroll-fade";
import {
  Menu,
  MenuContent,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { useGlobalSearch } from "~/hooks/use-global-search";
import { useInfiniteScroll } from "~/hooks/use-infinite-scroll";
import {
  anySourceDown,
  searchRowKey,
  searchTotal,
  sourceCount,
  SEARCH_MIN_QUERY,
  SEARCH_FACET_ORDER,
  SEARCH_RAIL_ORDER,
  type SearchCount,
  type SearchFacet,
  type SearchRow,
  type SearchSourceKey,
} from "~/lib/search-model";
import {
  buildSearchSections,
  moveSearchCaret,
  nextSearchFacet,
  searchCaretEdge,
  searchEntries,
  type SearchNotice,
  type SearchSection,
} from "~/lib/search-result-model";
import { useSidebarPins } from "~/components/template/sidebar-pinned";
import { PinnedMark } from "~/components/ui/atoms/pinned-mark";
import { PIN_TYPE_META, pinHref, type PinLabel } from "~/lib/pin-types";
import { normalizeAgentIconColor, resolveAgentLucideIcon } from "~/utils/agent-icons";
import { cn } from "~/utils/cn";
import { EmptyState } from "~/components/ui/molecules/empty-state";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { Modal, ModalContent, ModalTitle } from "~/components/ui/organisms/modal";
import { isImeComposing } from "~/lib/keyboard";

export type GlobalSearchModalProps = {
  open: boolean;
  onClose: () => void;
  /** Facet to preselect on open. Spec 3.1: a prop, never a URL param. */
  initialFacet?: SearchFacet;
};

type FacetLabel = {
  key: string;
  fallback: string;
  icon: LucideIcon | null;
  /** The field's placeholder while this facet is the page-given scope. */
  placeholder: { key: string; fallback: string };
};

/** Spec 3.3's table. Agents is `BookUser` here even though the nav item moved
 *  to `Bot`, because the facet rail is its own vocabulary. */
const FACET_LABEL: Record<SearchFacet, FacetLabel> = {
  all: {
    key: "search.facetAll",
    fallback: "All",
    icon: null,
    placeholder: { key: "search.placeholder", fallback: "Search chats, runs, agents, workflows, documents…" },
  },
  chats: {
    key: "search.facetChats",
    fallback: "Chats",
    icon: MessagesSquare,
    placeholder: { key: "search.placeholderChats", fallback: "Search chats…" },
  },
  runs: {
    key: "search.facetRuns",
    fallback: "Workflow runs",
    icon: Play,
    placeholder: { key: "search.placeholderRuns", fallback: "Search workflow runs…" },
  },
  agents: {
    key: "search.facetAgents",
    fallback: "Agents",
    icon: BookUser,
    placeholder: { key: "search.placeholderAgents", fallback: "Search agents…" },
  },
  workflows: {
    key: "search.facetWorkflows",
    fallback: "Workflows",
    icon: Workflow,
    placeholder: { key: "search.placeholderWorkflows", fallback: "Search workflows…" },
  },
  documents: {
    key: "search.facetDocuments",
    fallback: "Dataroom",
    icon: FileText,
    placeholder: { key: "search.placeholderDocuments", fallback: "Search the dataroom…" },
  },
};

/** Formatted on the client, never on the server: relative time is
 *  locale-sensitive and a server-rendered one is a React 19 hydration trap. */
function timeAgo(ts: number, t: (key: string, opts?: Record<string, unknown>) => string): string {
  const seconds = Math.floor((Date.now() - ts) / 1000);
  if (seconds < 60) return t("chatSearch.justNow");
  if (seconds < 3600) return t("chatSearch.minutesAgo", { count: Math.floor(seconds / 60) });
  if (seconds < 86400) return t("chatSearch.hoursAgo", { count: Math.floor(seconds / 3600) });
  return t("chatSearch.daysAgo", { count: Math.floor(seconds / 86400) });
}

function countText(count: SearchCount): string {
  return count.approximate ? `${count.value}+` : String(count.value);
}

function pinnedSearchRows(pins: readonly PinLabel[], query: string): SearchRow[] {
  const needle = query.trim().toLowerCase();
  return pins
    .filter((pin) => !needle || pin.title.toLowerCase().includes(needle))
    .map((pin) => ({
      id: pin.itemId,
      kind: PIN_TYPE_META[pin.itemType].searchKind,
      title: pin.title,
      meta: "",
      href: pinHref(pin),
      glyph: { icon: PIN_TYPE_META[pin.itemType].iconName, color: null },
      at: 0,
    }));
}

/**
 * The row glyph, for every kind. Its box is deliberately identical to
 * `AgentGlyph size="sm"` (`size-6 rounded-[6px]` with a `size-3.5` icon); keep
 * the two in step. `AgentGlyph` itself is not reused because it hard-codes its
 * own fallback and cannot render a resolved icon in a neutral colour, which is
 * what a run, workflow or document row needs.
 */
function SearchRowGlyph({ icon, color }: SearchRow["glyph"]) {
  const Icon = resolveAgentLucideIcon(icon) ?? FileText;
  // Keyed on whether an icon was configured, not on whether it resolved, which
  // is how `AgentGlyph` tints too: an agent whose stored icon name the current
  // Lucide build no longer has still reads as that agent's colour rather than
  // silently demoting to the "no icon at all" grey.
  const tint = !icon
    ? "var(--text-disabled)"
    : color
      ? normalizeAgentIconColor(color)
      : "var(--text-muted)";
  return (
    <span
      className="flex size-6 shrink-0 items-center justify-center rounded-[6px] border border-solid border-[var(--border-subtle)]"
      aria-hidden
    >
      <Icon className="size-3.5" strokeWidth={2} style={{ color: tint }} />
    </span>
  );
}

/**
 * The page-given scope, inside the field, ahead of the query: where this
 * search came from and what it is about, as the facet's own icon and name.
 *
 * Hovering turns the icon into an X, so the chip says how to remove itself
 * at the moment the pointer reaches it rather than carrying a second glyph
 * the rest of the time. Both icons stay mounted and cross-fade, so the chip
 * never changes width under the cursor.
 *
 * Out of the tab order on purpose: Tab belongs to the facet rail inside this
 * dialog (spec 3.7), and focus has to stay on the input. The keyboard path is
 * Backspace at the start of an empty field, handled by the dialog. The
 * pointer-down is swallowed for the same reason, so clicking the chip never
 * pulls focus off the input.
 */
function ScopeChip({
  icon: Icon,
  label,
  removeLabel,
  onRemove,
}: {
  icon: LucideIcon;
  label: string;
  removeLabel: string;
  onRemove: () => void;
}) {
  return (
    <Tooltip label={removeLabel}>
      <button
        type="button"
        tabIndex={-1}
        aria-label={removeLabel}
        onMouseDown={(event) => event.preventDefault()}
        onClick={onRemove}
        className="group/scope flex h-[24px] flex-none items-center gap-[5px] rounded-[6px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] pl-[6px] pr-[8px] text-small font-medium text-[var(--text-primary)] transition-colors duration-fast ease-out hover:border-[var(--border-default)] hover:bg-[var(--bg-tertiary)]"
      >
        <span className="relative flex size-3.5 flex-none items-center justify-center" aria-hidden>
          <Icon
            className="absolute size-3.5 text-[var(--text-secondary)] transition-opacity duration-fast ease-out group-hover/scope:opacity-0"
            strokeWidth={2}
          />
          <X
            className="absolute size-3.5 text-[var(--text-primary)] opacity-0 transition-opacity duration-fast ease-out group-hover/scope:opacity-100"
            strokeWidth={2}
          />
        </span>
        <span className="whitespace-nowrap">{label}</span>
      </button>
    </Tooltip>
  );
}

function KeyCap({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[4px] text-[11px] font-medium text-[var(--text-secondary)]">
      {children}
    </span>
  );
}

export function GlobalSearchModal({ open, onClose, initialFacet = "all" }: GlobalSearchModalProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const facetRefs = useRef(new Map<SearchFacet, HTMLButtonElement>());
  const baseId = useId();

  const {
    query,
    setQuery,
    facet,
    setFacet,
    sort,
    setSort,
    response,
    loading,
    zeroQuery,
    scope,
    clearScope,
    settled,
    hasMore,
    loadingMore,
    loadMore,
  } = useGlobalSearch({ open, initialFacet });
  const listboxRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useInfiniteScroll({
    rootRef: listboxRef,
    enabled: open && hasMore && !loadingMore,
    onLoadMore: loadMore,
  });

  const { pins } = useSidebarPins();
  const pinned = useMemo(() => pinnedSearchRows(pins, query), [pins, query]);
  const sections = useMemo(
    () => buildSearchSections(response, { facet, sort, pinned }),
    [response, facet, sort, pinned],
  );
  const entries = useMemo(() => searchEntries(sections), [sections]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const searchIdentity = `${facet} ${sort} ${query.trim()}`;
  const caretIdentityRef = useRef<string | null>(null);
  const caretResetPendingRef = useRef(true);

  useEffect(() => {
    if (caretIdentityRef.current !== searchIdentity) {
      caretIdentityRef.current = searchIdentity;
      caretResetPendingRef.current = true;
    }
  }, [searchIdentity]);

  useEffect(() => {
    const reset = caretResetPendingRef.current || !settled;
    if (settled) caretResetPendingRef.current = false;
    setActiveId((current) =>
      !reset && current != null && entries.some((entry) => entry.id === current)
        ? current
        : (entries[0]?.id ?? null),
    );
  }, [entries, settled]);

  const domId = (entryId: string) => `${baseId}-${entryId}`;

  useEffect(() => {
    if (!activeId) return;
    // "nearest" and not "center": centring would jump the list on every arrow.
    document.getElementById(`${baseId}-${activeId}`)?.scrollIntoView({ block: "nearest" });
  }, [activeId, baseId]);

  // The rail scrolls, so Tab can land on a chip that is off-screen (spec 3.7
  // cycles facets with Tab and never moves DOM focus off the input, so the
  // browser will not scroll it into view for us). "nearest" keeps the rail
  // still whenever the chip is already showing; `block` is "nearest" too so
  // this never nudges the result list vertically.
  useEffect(() => {
    if (!open) return;
    facetRefs.current.get(facet)?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [facet, open]);

  // Unmounts at once rather than animating out: closing clears the query and
  // results (spec 3.8), which would blank the panel mid-exit. Never rendered on
  // the server either, so there is no hydration surface.
  if (!open) return null;

  const listboxId = `${baseId}-listbox`;
  const scopeLabel = scope ? FACET_LABEL[scope] : null;
  const total = searchTotal(response);
  const facetLabel = (key: SearchFacet) => t(FACET_LABEL[key].key, FACET_LABEL[key].fallback);

  const openRow = (row: SearchRow) => {
    navigate(row.href);
    onClose();
  };

  function onKeyDown(event: React.KeyboardEvent) {
    if (isImeComposing(event)) return;
    // Backspace past the start of the field removes the chip, the way a
    // token field removes its last token. Only with nothing selected and the
    // caret at 0, so it never eats a character the user meant to delete.
    if (
      event.key === "Backspace" &&
      scope &&
      event.target === inputRef.current &&
      inputRef.current.selectionStart === 0 &&
      inputRef.current.selectionEnd === 0
    ) {
      event.preventDefault();
      clearScope();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveId(moveSearchCaret(entries, activeId, 1));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveId(moveSearchCaret(entries, activeId, -1));
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      setActiveId(searchCaretEdge(entries, "home"));
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      setActiveId(searchCaretEdge(entries, "end"));
      return;
    }
    if (event.key === "Tab") {
      // Unconditional, which is what traps focus: the input is the only
      // focusable thing the user ever needs, and Tab's job inside this dialog
      // is the facet rail (spec 3.7). Stopped here, or the dialog's focus
      // trap would also move focus (Shift+Tab to the last control).
      event.preventDefault();
      event.stopPropagation();
      setFacet(nextSearchFacet(facet, event.shiftKey ? -1 : 1));
      return;
    }
    if (event.key === "Enter" && !isImeComposing(event)) {
      const entry = entries.find((candidate) => candidate.id === activeId);
      if (!entry) return;
      event.preventDefault();
      if (event.metaKey || event.ctrlKey) {
        window.open(entry.row.href, "_blank", "noopener");
        return;
      }
      openRow(entry.row);
    }
  }

  // Typing anywhere in the dialog re-focuses the input, so the overlay never
  // gets into a state where keystrokes go nowhere. Spec 3.7.
  function onKeyDownCapture(event: React.KeyboardEvent) {
    if (event.key.length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
    if (document.activeElement === inputRef.current) return;
    inputRef.current?.focus();
  }

  function noticeText(notice: SearchNotice): string {
    return t("search.sourceUnavailable", "{{facet}} could not be searched. Try again.", {
      facet: facetLabel(notice.key),
    });
  }

  function sectionTitle(section: SearchSection): string {
    if (section.key === "pinned") return t("sidebar.pinned", "Pinned");
    return facetLabel(section.key as SearchFacet);
  }

  const hasRows = sections.some((section) => section.rows.length > 0);
  const showEmptyState = !hasRows && query.trim().length >= SEARCH_MIN_QUERY;
  const showNothingRecent =
    zeroQuery &&
    facet === "all" &&
    sections.length === 0 &&
    !loading &&
    SEARCH_FACET_ORDER.some((key) => response.sources[key].state !== "not-searched");

  function footerRight(): string {
    if (loading) return t("search.searching", "Searching…");
    const suffix = anySourceDown(response)
      ? ` · ${t("search.someUnavailable", "some sources unavailable")}`
      : "";
    if (zeroQuery) return `${t("search.typeToSearch", "Type to search")}${suffix}`;
    if (total.value === 0) return `${t("search.noResultsFooter", "No results")}${suffix}`;
    return `${t("search.results", "{{count}} results", { count: total.value })}${total.approximate ? "+" : ""}${suffix}`;
  }

  return (
    <Modal open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      {/* 840 wide and anchored near the top rather than centred, so the panel
          does not jump as results come and go. */}
      <ModalContent
        size="lg"
        hideClose
        initialFocus={inputRef}
        className="top-[12dvh] h-[76dvh] min-h-[320px] max-h-none translate-y-0"
      >
        <ModalTitle className="sr-only">{t("search.title", "Search")}</ModalTitle>
        {/* The key handlers sit inside the panel, not on it, so the Tab branch
            can stop the event before the dialog's focus trap sees it. */}
        <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown} onKeyDownCapture={onKeyDownCapture}>
          {/* `pb-[2px]`, not the 8px the gap reads as: the rail below carries 6px
              of its own inside its scroller, room its selected chip's shadow
              needs, so the two together keep the original 8px. */}
          <div className="flex flex-none items-center gap-[8px] px-[12px] pb-[2px] pt-[10px]">
            <div className="flex h-[36px] min-w-0 flex-1 items-center gap-[10px] rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] px-[10px]">
              <Search className="size-4 flex-none text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
              {scope && scopeLabel?.icon ? (
                <ScopeChip
                  icon={scopeLabel.icon}
                  label={facetLabel(scope)}
                  removeLabel={t("search.removeScope", "Remove the {{scope}} filter", {
                    scope: facetLabel(scope),
                  })}
                  onRemove={clearScope}
                />
              ) : null}
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-body text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                placeholder={
                  scopeLabel
                    ? t(scopeLabel.placeholder.key, scopeLabel.placeholder.fallback)
                    : t(FACET_LABEL.all.placeholder.key, FACET_LABEL.all.placeholder.fallback)
                }
                role="combobox"
                aria-expanded="true"
                aria-controls={listboxId}
                aria-activedescendant={activeId ? domId(activeId) : undefined}
                aria-label={t("search.title", "Search")}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            <Menu>
              <MenuTrigger asChild>
                <button
                  type="button"
                  className="flex h-[32px] flex-none items-center gap-[6px] rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[12px] text-small font-medium text-[var(--text-primary)]"
                  aria-label={t("search.sort", "Sort results")}
                >
                  <ArrowUpDown className="size-3.5" strokeWidth={2} aria-hidden />
                  <span>
                    {sort === "name"
                      ? t("search.sortName", "A–Z")
                      : t("search.sortRecent", "Most recent")}
                  </span>
                  <ChevronDown className="size-3" strokeWidth={2} aria-hidden />
                </button>
              </MenuTrigger>
              <MenuContent
                align="end"
                // Radix returns focus to the trigger by default, and spec 3.7
                // requires the input to hold DOM focus for the entire session.
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  inputRef.current?.focus();
                }}
              >
                <MenuRadioGroup
                  value={sort}
                  onValueChange={(value) => setSort(value === "name" ? "name" : "recent")}
                >
                  <MenuRadioItem value="recent">{t("search.sortRecent", "Most recent")}</MenuRadioItem>
                  <MenuRadioItem value="name">{t("search.sortName", "A–Z")}</MenuRadioItem>
                </MenuRadioGroup>
              </MenuContent>
            </Menu>
            <button
              type="button"
              onClick={onClose}
              className="flex size-[28px] flex-none items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              aria-label={t("search.close", "Close search")}
            >
              <X className="size-4" strokeWidth={2} aria-hidden />
            </button>
          </div>

          <div className="flex-none border-b border-solid border-[var(--border-subtle)] pb-[4px]">
            <ScrollFade
              axis="horizontal"
              // Seven chips fit 840px with room for their counts to grow; past
              // that, one scrolling row rather than a second wrapped row: the
              // rail stays a single line, and the edge fade is what says a chip
              // is cut - the thing a bare `overflow-x-auto` was missing. The
              // border-b lives on the wrapper, outside the mask, or the divider
              // would fade out at both ends with the chips.
              //
              // `py-[6px]` is room, not spacing: a scroller clips on both axes
              // once one of them scrolls, so a chip exactly as tall as the rail
              // lost its border and shadow to the rail's own edge. The header
              // above and the wrapper below give the 6px back.
              //
              // The scrollbar is suppressed here alone: the app reserves a thin
              // track on every scroller, and 11px of it under a 26px rail is
              // taller than the gap it sits in. The `!` is load-bearing - app.css
              // sets `* { scrollbar-width: thin }` outside any cascade layer, and
              // unlayered CSS beats every Tailwind utility no matter how specific.
              className="flex gap-[6px] overflow-x-auto px-[12px] py-[6px] [scrollbar-width:none]! [&::-webkit-scrollbar]:hidden"
              role="tablist"
              aria-orientation="horizontal"
              aria-label={t("search.facets", "Filter results")}
            >
              {SEARCH_RAIL_ORDER.map((key) => {
                const label = FACET_LABEL[key];
                const Icon = label.icon;
                const selected = facet === key;
                const source = key === "all" ? null : response.sources[key];
                const down = source?.state === "unavailable";
                // A source nobody searched has no count to show. Rendering `0`
                // there would read as a real zero and say there are no matching
                // chats when there are eight.
                const unrun = source?.state === "not-searched";
                const count = key === "all" ? total : sourceCount(response.sources[key as SearchSourceKey]);
                return (
                  <button
                    key={key}
                    ref={(node) => {
                      if (node) facetRefs.current.set(key, node);
                      else facetRefs.current.delete(key);
                    }}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    // Unavailable, but still clickable: the section body is where
                    // the reason is told.
                    aria-disabled={down || undefined}
                    onClick={() => setFacet(key)}
                    className={cn(
                      "flex h-[26px] flex-none items-center gap-[6px] whitespace-nowrap rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-[10px] text-small font-medium text-[var(--text-secondary)]",
                      "hover:border-[var(--border-default)] hover:text-[var(--text-primary)]",
                      selected &&
                        "border-[var(--border-default)] bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-elevation-1",
                    )}
                  >
                    {Icon ? <Icon className="size-3" strokeWidth={2} aria-hidden /> : null}
                    <span>{t(label.key, label.fallback)}</span>
                    {unrun ? null : (
                      <span
                        className={cn(
                          "tabular-nums",
                          selected ? "text-[var(--text-muted)]" : "text-[var(--text-disabled)]",
                        )}
                      >
                        {down ? "-" : countText(count)}
                      </span>
                    )}
                  </button>
                );
              })}
            </ScrollFade>
          </div>

          <div
            id={listboxId}
            ref={listboxRef}
            role="listbox"
            aria-label={t("search.title", "Search")}
            // Loading dims the body and nothing else: the previous result set
            // stays rendered, so the list never reflows mid-request. No spinner
            // and no skeleton (spec 3.6).
            className={cn("min-h-0 flex-1 overflow-auto p-[6px]", loading && "opacity-60")}
          >
            {showEmptyState ? (
              <EmptyState
                role="status"
                icon={<Search />}
                title={t("search.noResultsTitle", 'No results for "{{query}}"', { query: query.trim() })}
                description={t("search.noResultsHint", "Try a shorter query, or a different filter.")}
                className="py-12"
              />
            ) : null}

            {showNothingRecent ? (
              <EmptyState
                size="compact"
                title={t("search.nothingRecent", "Nothing recent yet. Type to search everything.")}
                className="px-[10px] py-6"
              />
            ) : null}

            {sections.map((section, index) => {
              const pinnedSection = section.key === "pinned";
              const resultsAfterPins = !section.headed && index > 0;
              return (
              <div
                key={section.key}
                className={cn(
                  pinnedSection &&
                    "rounded-[12px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-[4px]",
                  index > 0 && "mt-[8px]",
                )}
              >
                {resultsAfterPins ? (
                  <div className="flex h-[28px] items-center px-[10px]">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {t("search.resultsHeading", "Results")}
                    </span>
                  </div>
                ) : null}
                {section.headed ? (
                  <div className="mt-[6px] flex h-[28px] items-center justify-between gap-[8px] px-[10px] first:mt-0">
                    <span className="inline-flex items-center gap-[6px] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {pinnedSection ? (
                        <Pin className="size-3 rotate-45 text-[var(--accent-orange)]" strokeWidth={2.25} aria-hidden />
                      ) : null}
                      {sectionTitle(section)}
                    </span>
                    <span className="text-[11px] font-medium tabular-nums text-[var(--text-disabled)]">
                      {countText(
                        sourceCount({ rows: section.rows, total: section.total, state: section.state }),
                      )}
                    </span>
                  </div>
                ) : null}

                {section.notices.map((notice) => (
                  <p
                    key={`${notice.key}:${notice.kind}`}
                    className="px-[10px] py-[8px] text-body text-[var(--text-muted)]"
                  >
                    {noticeText(notice)}
                  </p>
                ))}

                {section.rows.map((row) => {
                  const entryId = `row:${searchRowKey(row)}`;
                  return (
                    <div
                      key={entryId}
                      id={domId(entryId)}
                      role="option"
                      aria-selected={entryId === activeId}
                      onMouseEnter={() => setActiveId(entryId)}
                      onClick={() => openRow(row)}
                      className={cn(
                        "flex cursor-pointer items-center gap-[10px] rounded-[10px] px-[10px] py-[8px] hover:bg-[var(--bg-elevated)]",
                        entryId === activeId && "bg-[var(--bg-tertiary)]",
                      )}
                    >
                      <SearchRowGlyph {...row.glyph} />
                      <span className="min-w-0 flex-1 truncate text-body text-[var(--text-primary)]">
                        {row.title || t("search.untitled", "Untitled")}
                      </span>
                      {section.headed && !pinnedSection ? null : (
                        <span className="flex-none rounded-[6px] border border-solid border-[var(--border-subtle)] px-[6px] text-[11px] font-medium leading-[18px] text-[var(--text-secondary)]">
                          {facetLabel(row.kind)}
                        </span>
                      )}
                      {pinnedSection ? (
                        <PinnedMark variant="accent" />
                      ) : row.status ? (
                        <RunStatusPill status={row.status} />
                      ) : (
                        <span className="flex-none text-small leading-[16px] text-[var(--text-muted)]">
                          {row.kind === "chats" ? `${row.meta} · ${timeAgo(row.at, t)}` : row.meta}
                        </span>
                      )}
                    </div>
                  );
                })}

              </div>
              );
            })}

            {hasMore ? (
              <div ref={sentinelRef} className="px-[10px] py-[12px] text-center text-small text-[var(--text-muted)]">
                {loadingMore ? t("search.loadingMore", "Loading more…") : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-none items-center justify-between gap-[12px] border-t border-solid border-[var(--border-subtle)] px-[12px] py-[10px] text-small text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-[14px]">
              <span className="inline-flex items-center gap-[6px]">
                <KeyCap>↑</KeyCap>
                <KeyCap>↓</KeyCap>
                {t("search.hintNavigate", "navigate")}
              </span>
              <span className="inline-flex items-center gap-[6px]">
                <KeyCap>↵</KeyCap>
                {t("search.hintOpen", "open")}
              </span>
              <span className="inline-flex items-center gap-[6px]">
                <KeyCap>tab</KeyCap>
                {t("search.hintFilter", "filter")}
              </span>
              <span className="inline-flex items-center gap-[6px]">
                <KeyCap>esc</KeyCap>
                {t("search.hintClose", "close")}
              </span>
            </span>
            <span className="tabular-nums">{footerRight()}</span>
          </div>
        </div>
      </ModalContent>
    </Modal>
  );
}
