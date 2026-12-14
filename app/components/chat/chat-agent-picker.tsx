/**
 * Summoned agent picker for the chat sandbox — the setup wizard's step-1 grid
 * re-hosted in the `Modal` organism, which supplies the focus trap, Escape and
 * backdrop dismissal, and an accessible close button the hand-rolled wizard
 * dialog lacked. Selecting an agent resolves immediately (fires `onSelect` and
 * closes): there are no steps and no Continue.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import { useTimeZone } from "~/hooks/use-time-zone";
import { Button } from "~/components/ui/atoms/button";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/molecules/select";
import { SortHeaderCell } from "~/components/ui/molecules/sort-header";
import { ViewToggle } from "~/components/ui/molecules/view-toggle";
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "~/components/ui/organisms/modal";
import { ScrollFade } from "~/components/scroll-fade";
import { AgentCard, AGENT_CARD_BLURB_MAX, TagsCell } from "~/components/agent/agent-card";
import { AgentGlyph } from "~/components/chat/agent-glyph";
import {
  derivePublisherOptions,
  deriveSelectorSort,
  filterPersonas,
  nextSelectorColSort,
  personaBlurb,
  readStoredSelectorView,
  runsCountLabel,
  sortPersonas,
  writeStoredSelectorView,
  type SelectorColSort,
  type SelectorPersona,
  type SelectorSortKey,
  type SelectorSortOrder,
  type SelectorView,
} from "~/components/chat/agent-selector-logic";
import { formatShortDate } from "~/utils/format";

/**
 * Column grid for the list view — mirrors the Agent Library published-tab
 * spine (LIBRARY_GRID_PUBLISHED) minus the disclosure gutter and row menu,
 * plus a trailing selection-check column.
 */
const SELECTOR_LIST_GRID =
  "grid w-full min-w-[46rem] grid-cols-[minmax(11rem,1.5fr)_minmax(8rem,1fr)_minmax(4.5rem,0.6fr)_minmax(10rem,1.2fr)_2rem] items-center gap-x-3 px-4";

export type ChatAgentPickerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The agents to choose from. */
  personas: SelectorPersona[];
  /** The id of the agent currently chosen, which the picker marks with a check. */
  selectedAgentId: string;
  /** Fired with the picked agent id; the picker also closes via `onOpenChange(false)`. */
  onSelect: (agentId: string) => void;
};

/**
 * The dialog for choosing a chat's agent: search by name or domain, sort,
 * filter by publisher, and switch between a card grid and a sortable list.
 * Picking an agent selects it at once and closes the dialog; there are no
 * steps and no Continue button.
 *
 * It is a controlled `Modal` (`open` and `onOpenChange`), so it traps focus and
 * closes on Escape or a click outside. The search and filters reset each time
 * it opens, and it remembers whether the reader chose the grid or the list.
 */
export function ChatAgentPicker({ open, onOpenChange, personas, selectedAgentId, onSelect }: ChatAgentPickerProps) {
  const timeZone = useTimeZone();
  const { t } = useTranslation("common");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<SelectorView>("grid");
  const [sortOrder, setSortOrder] = useState<SelectorSortOrder>("recent");
  const [publisher, setPublisher] = useState("all");
  const [colSort, setColSort] = useState<SelectorColSort | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Reset the filters and restore the stored view preference on every open —
  // the wizard did this in its hand-rolled reset effect; Radix now owns the
  // Escape/focus wiring that used to live alongside it.
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setPublisher("all");
    setSortOrder("recent");
    setColSort(null);
    const storedView = readStoredSelectorView();
    if (storedView) setView(storedView);
  }, [open]);

  const publisherOptions = useMemo(() => derivePublisherOptions(personas), [personas]);
  const selectorSort = deriveSelectorSort(colSort, sortOrder);
  const visiblePersonas = useMemo(
    () =>
      sortPersonas(filterPersonas(personas, { query, publisher }), deriveSelectorSort(colSort, sortOrder)),
    [personas, query, publisher, colSort, sortOrder],
  );

  // Search/sort/filter change the result set; jump back to the top so the
  // user never lands mid-scroll in a reshuffled canvas.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [query, publisher, sortOrder, colSort]);

  const handleViewChange = (next: SelectorView) => {
    setView(next);
    writeStoredSelectorView(next);
  };
  const handleColSort = (key: SelectorSortKey) =>
    setColSort((prev) => nextSelectorColSort(deriveSelectorSort(prev, sortOrder), key));

  const handleSelect = (agentId: string) => {
    onSelect(agentId);
    onOpenChange(false);
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent size="lg" className="h-[min(720px,85vh)] max-w-[920px]">
        <ModalHeader className="shrink-0">
          <ModalTitle>{t("chat.wizard.selectAgent", "Select an Agent")}</ModalTitle>
        </ModalHeader>

        <ModalBody className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <SearchInput
              size="lg"
              className="min-w-[240px] flex-1 pr-[5px]"
              value={query}
              onValueChange={setQuery}
              placeholder={t("chat.wizard.searchPlaceholder", "Search by name or domain...")}
              aria-label={t("chat.wizard.searchAgents", "Search agents")}
              trailing={<ViewToggle value={view} onValueChange={handleViewChange} />}
            />
            <Select
              value={sortOrder}
              onValueChange={(next) => {
                setSortOrder(next as SelectorSortOrder);
                setColSort(null);
              }}
            >
              <SelectTrigger
                aria-label={t("chat.picker.sortAgents", "Sort agents")}
                className="h-[38px] w-auto shrink-0 cursor-pointer rounded-[10px] border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 text-small font-medium duration-fast hover:border-[var(--border-default)]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">{t("chat.wizard.mostRecent", "Most Recent")}</SelectItem>
                <SelectItem value="name">{t("chat.wizard.nameAZ", "Name A–Z")}</SelectItem>
                <SelectItem value="runs">{t("chat.wizard.mostUsed", "Most Used")}</SelectItem>
              </SelectContent>
            </Select>
            <Select value={publisher} onValueChange={setPublisher}>
              <SelectTrigger
                aria-label={t("chat.picker.filterByPublisher", "Filter by publisher")}
                className="h-[38px] w-auto shrink-0 cursor-pointer rounded-[10px] border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3 text-small font-medium duration-fast hover:border-[var(--border-default)]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {publisherOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {t(option.label, option.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {personas.length === 0 ? (
            <p className="rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-6 text-center text-small text-[var(--text-muted)]">
              {t("chat.wizard.noAgentsAvailable", "No agents available yet.")}
            </p>
          ) : visiblePersonas.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-[10px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-4 py-8">
              <p className="text-center text-small text-[var(--text-muted)]">
                {query.trim()
                  ? t("chat.wizard.noAgentsMatchQuery", { query: query.trim(), defaultValue: "No agents match \"{{query}}\"." })
                  : t("chat.wizard.noAgentsMatchFilters", "No agents match the current filters.")}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setQuery("");
                  setPublisher("all");
                }}
              >
                {t("chat.wizard.clearSearchAndFilters", "Clear search and filters")}
              </Button>
            </div>
          ) : view === "grid" ? (
            <ScrollFade scrollRef={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3 p-0.5 sm:grid-cols-3">
                {visiblePersonas.map((persona) => {
                  const selected = persona.id === selectedAgentId;
                  return (
                    <AgentCard
                      key={persona.id}
                      selected={selected}
                      overlay={
                        <button
                          type="button"
                          aria-pressed={selected}
                          aria-label={t("chat.picker.selectAgentLabel", { name: persona.name, defaultValue: "Select agent {{name}}" })}
                          onClick={() => handleSelect(persona.id)}
                          className="absolute inset-0 z-0 cursor-pointer rounded-[10px] focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                        />
                      }
                      iconName={persona.iconName}
                      color={persona.color}
                      name={persona.name}
                      blurb={personaBlurb(persona.systemPrompt, AGENT_CARD_BLURB_MAX)}
                      tags={persona.tags}
                      publisher={persona.publishedByName}
                      publishedOn={persona.updatedAt != null ? formatShortDate(persona.updatedAt, timeZone) : null}
                      runs={runsCountLabel(persona.usage, t)}
                      headerTrailing={
                        selected ? (
                          <Check
                            className="size-4 shrink-0 text-[var(--accent-orange)]"
                            strokeWidth={2.4}
                            aria-hidden
                          />
                        ) : null
                      }
                    />
                  );
                })}
              </div>
            </ScrollFade>
          ) : (
            <ScrollFade
              scrollRef={scrollRef}
              className="min-h-0 flex-1 overflow-auto rounded-[10px] border border-solid border-[var(--border-subtle)]"
            >
              <div className="sticky top-0 z-20 border-b border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]">
                <div className={`${SELECTOR_LIST_GRID} py-2 text-[11px] font-semibold tracking-wide`}>
                  <SortHeaderCell label={t("chat.picker.colAgent", "Agent")} sortKey="name" sort={selectorSort} onSort={handleColSort} />
                  <span className="min-w-0 truncate text-[var(--text-muted)]">{t("chat.picker.colTags", "Tags")}</span>
                  <SortHeaderCell label={t("chat.picker.colRuns", "Runs")} sortKey="runs" sort={selectorSort} onSort={handleColSort} />
                  <SortHeaderCell
                    label={t("chat.picker.colPublishedBy", "Published by")}
                    sortKey="publishedBy"
                    sort={selectorSort}
                    onSort={handleColSort}
                  />
                  <span aria-hidden />
                </div>
              </div>
              {visiblePersonas.map((persona) => {
                const selected = persona.id === selectedAgentId;
                return (
                  <button
                    key={persona.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelect(persona.id)}
                    className={`${SELECTOR_LIST_GRID} relative border-b border-solid border-[var(--border-subtle)] py-3 text-left transition-colors duration-fast ease-out after:pointer-events-none after:absolute after:inset-[3px] after:rounded-[6px] after:content-[''] last:border-b-0 focus:outline-none focus-visible:after:shadow-[var(--shadow-focus)] ${
                      selected ? "bg-[var(--bg-tertiary)]" : "hover:bg-[var(--bg-tertiary)]"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <AgentGlyph iconName={persona.iconName} color={persona.color} size="md" />
                      <span className="truncate text-body font-medium leading-[1.4] text-[var(--text-primary)]">
                        {persona.name}
                      </span>
                    </span>
                    <span className="flex min-w-0 items-center text-small font-medium leading-[1.4] text-[var(--text-secondary)]">
                      <TagsCell tags={persona.tags} />
                    </span>
                    <span className="truncate text-small font-medium leading-[1.4] text-[var(--text-secondary)] tabular-nums">
                      {persona.usage != null && persona.usage > 0 ? persona.usage.toLocaleString("en-US") : "-"}
                    </span>
                    <span className="truncate text-small font-medium leading-[1.4] text-[var(--text-secondary)]">
                      {persona.publishedByName}
                      {persona.updatedAt != null ? (
                        <span className="text-[var(--text-muted)] tabular-nums">
                          {" "}
                          · {formatShortDate(persona.updatedAt, timeZone)}
                        </span>
                      ) : null}
                    </span>
                    <span className="flex items-center justify-end">
                      {selected && (
                        <Check
                          className="size-4 shrink-0 text-[var(--accent-orange)]"
                          strokeWidth={2.4}
                          aria-hidden
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </ScrollFade>
          )}
        </ModalBody>

        <ModalFooter className="justify-start pb-4 pt-3">
          <span className="text-small font-medium text-[var(--text-muted)] tabular-nums">
            {t("chat.wizard.agentCount", { count: visiblePersonas.length, defaultValue: "{{count}} agents" })}
          </span>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
