/**
 * The composer's inline agent control (design §6). Replaces the context tray's
 * agent chip and, as the primary surface, the `ChatAgentPicker` modal - which
 * survives behind the "Browse all agents" footer for orgs with enough agents to
 * need sort, filter, and card browsing.
 *
 * Borderless by design: no resting background, no outline, a chevron as the
 * only affordance. A locked thread drops the chevron, which is what says the
 * agent is no longer a choice.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown } from "lucide-react";

import { SearchInput } from "~/components/ui/molecules/search-input";
import {
  MENU_ROW_CLASS,
  MENU_SEPARATOR_CLASS,
  MENU_TRAILING_ICON_CLASS,
} from "~/components/ui/molecules/menu";
import { cn } from "~/utils/cn";
import { AgentGlyph } from "./agent-glyph";
import { Flyout } from "./composer-flyout";
import type { AgentTriggerOption, AgentTriggerState } from "./chat-agent-dropdown-core";

/**
 * Fixed panel width, in px. `align="above"` needs one, and the row it has to
 * fit is a glyph, a name, a blurb capped at 140px and a check: at 320 the name
 * keeps ~100px of its own, which is a real agent name rather than an ellipsis.
 * Same number as the mention popover, deliberately - the two panels open over
 * the same card, and a pair that agreed to within a few px would read as a
 * mistake rather than as a choice.
 */
const AGENT_PANEL_WIDTH = 320;

export type ChatAgentDropdownProps = {
  state: AgentTriggerState;
  options: AgentTriggerOption[];
  selectedAgentId: string;
  onSelect: (agentId: string) => void;
  /** Open the full `ChatAgentPicker` modal. */
  onBrowseAll: () => void;
  /** Open the agent settings sheet (locked threads only). */
  onOpenSettings: () => void;
};

const TRIGGER_LABEL: Record<AgentTriggerState["state"], string> = {
  unselected: "chat.agent.choose",
  selected: "chat.agent.change",
  locked: "chat.agent.settings",
};

export function ChatAgentDropdown({
  state,
  options,
  selectedAgentId,
  onSelect,
  onBrowseAll,
  onOpenSettings,
}: ChatAgentDropdownProps) {
  const { t } = useTranslation("common");
  const anchorRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [searchNode, setSearchNode] = useState<HTMLInputElement | null>(null);

  const locked = state.state === "locked";

  /**
   * Close and hand focus back to the trigger. Every dismissal a keyboard user
   * can reach goes through here, because the panel is portalled: unmounting it
   * without this drops focus to `document.body`, i.e. the top of the document.
   */
  const close = useCallback(() => {
    setOpen(false);
    anchorRef.current?.focus();
  }, []);

  // Click-outside and Escape. The panel opens upward from the trigger, over
  // the textarea (see the `align="above"` note below), so a hover-open would
  // cover what is being typed every time the pointer crossed the control row.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (anchorRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      // No focus restore here: the pointer has already moved focus deliberately.
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      // The search field clears itself on the first Escape and marks it handled.
      if (e.key === "Escape" && !e.defaultPrevented) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  // A thread that locks mid-session unmounts the panel; drop the open flag with
  // it, so nothing is left listening and an unlock cannot reopen a stale panel.
  useEffect(() => {
    if (locked) setOpen(false);
  }, [locked]);

  /**
   * Focus the search box once the panel is really in the document. Neither a
   * ref callback nor `autoFocus` works here: both fire during commit, while
   * `Portal` still has its container detached from `document.body` (it attaches
   * it in an effect, which runs after its children's commit work), and focusing
   * a detached node is a no-op. Holding the node in state defers the call to
   * this effect one commit later, when the panel is mounted for real.
   */
  useEffect(() => {
    searchNode?.focus();
  }, [searchNode]);

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return options;
    return options.filter((option) => option.name.toLowerCase().includes(needle));
  }, [options, query]);

  const handleTriggerClick = () => {
    if (locked) {
      onOpenSettings();
      return;
    }
    setOpen((v) => !v);
  };

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        data-tour="chat-agent"
        onClick={handleTriggerClick}
        aria-haspopup={locked ? undefined : "listbox"}
        aria-expanded={locked ? undefined : open}
        aria-controls={open ? listboxId : undefined}
        aria-label={t(TRIGGER_LABEL[state.state])}
        className={cn(
          // 10px is `--radius-md`, shared with the `+` and send triggers that
          // sit either side of this one in the composer's control row.
          "flex h-[32px] min-w-0 max-w-[240px] items-center gap-[6px] rounded-[10px] px-[8px] text-small text-[var(--text-secondary)] transition-colors duration-fast ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
          locked
            ? "cursor-default text-[var(--text-muted)]"
            : "hover:bg-[var(--bg-tertiary)]",
        )}
      >
        {state.state === "unselected" ? (
          <>
            <span className="flex items-center" data-candidates aria-hidden>
              {state.candidates.map((candidate, index) => (
                <AgentGlyph
                  key={candidate.id}
                  iconName={candidate.iconName}
                  color={candidate.color}
                  size="sm"
                  className={cn(
                    "bg-[var(--bg-primary)] ring-2 ring-[var(--bg-primary)]",
                    index > 0 && "-ml-[8px]",
                  )}
                />
              ))}
            </span>
            <span className="truncate font-medium">{t("chat.agent.choose")}</span>
          </>
        ) : (
          <>
            <AgentGlyph iconName={state.agent.iconName} color={state.agent.color} size="sm" />
            <span className="truncate font-medium">{state.agent.name}</span>
          </>
        )}
        {!locked && (
          <ChevronDown
            data-chevron
            className="size-[14px] shrink-0 text-[var(--text-muted)]"
            strokeWidth={2}
            aria-hidden
          />
        )}
      </button>

      {!locked && (
        // `presentation` because this panel hosts a search input, a listbox and
        // a plain button; the flyout's default `menu` role may own only
        // menuitems, and would make the listbox inside it invalid.
        //
        // `above` at a fixed width, not the default `top`: that mode puts the
        // panel's left edge on the anchor's RIGHT edge and pins it near the
        // bottom of the viewport, so the list opened beside the trigger and
        // hung below it, over the tab and the disclaimer. `above` sits it on
        // the trigger's top edge instead, growing upward over the textarea.
        <Flyout
          anchorRef={anchorRef}
          panelRef={panelRef}
          open={open}
          align="above"
          width={AGENT_PANEL_WIDTH}
          role="presentation"
        >
          <div className="flex max-h-[360px] flex-col">
            <div className="shrink-0 pb-1.5">
              <SearchInput
                size="sm"
                ref={setSearchNode}
                value={query}
                onValueChange={setQuery}
                placeholder={t("chat.agent.search")}
                aria-label={t("chat.agent.search")}
              />
            </div>

            <ul
              id={listboxId}
              role="listbox"
              aria-label={t("chat.agent.choose")}
              className="min-h-0 flex-1 overflow-y-auto"
            >
              {matches.length === 0 ? (
                <li role="presentation" className="px-2.5 py-[5px] text-small text-[var(--text-muted)]">
                  {t("chat.agent.noMatches")}
                </li>
              ) : (
                matches.map((option) => {
                  const current = option.id === selectedAgentId;
                  return (
                    // `presentation` keeps the listbox owning only its options:
                    // an `li`'s implicit `listitem` role is not a legal child.
                    <li key={option.id} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={current}
                        onClick={() => {
                          onSelect(option.id);
                          close();
                        }}
                        className={cn(MENU_ROW_CLASS, "w-full text-left text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]")}
                      >
                        <AgentGlyph iconName={option.iconName} color={option.color} size="sm" />
                        <span className="min-w-0 flex-1 truncate">{option.name}</span>
                        {option.blurb && (
                          <span className="hidden min-w-0 max-w-[140px] truncate text-small text-[var(--text-muted)] sm:block">
                            {option.blurb}
                          </span>
                        )}
                        {current && (
                          <Check className={cn(MENU_TRAILING_ICON_CLASS, "text-[var(--text-primary)]")} aria-hidden />
                        )}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>

            <div className={MENU_SEPARATOR_CLASS} />
            <div className="shrink-0">
              <button
                type="button"
                onClick={() => {
                  close();
                  onBrowseAll();
                }}
                className={cn(MENU_ROW_CLASS, "w-full text-left text-[var(--text-primary)] hover:bg-[var(--bg-tertiary)]")}
              >
                <span className="min-w-0 flex-1 truncate">{t("chat.agent.browseAll")}</span>
              </button>
            </div>
          </div>
        </Flyout>
      )}
    </>
  );
}
