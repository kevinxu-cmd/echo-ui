/**
 * The composer card (design §2). Assembles the attachment chips, the textarea,
 * the control row and the under-card tab, and owns the `@` mention keyboard
 * handling - which lives here rather than in the popover because the keys land
 * on the textarea.
 *
 * Fully controlled. The draft, the caret, the agent and the dataroom scope all
 * stay in the route; the only state here is mention popover UI, meaning which
 * row is active and whether Escape has dismissed the list.
 */
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { ArrowUp, Brain, Square } from "lucide-react";

import { cn } from "~/utils/cn";
import { ChatAgentDropdown } from "./chat-agent-dropdown";
import type { AgentTriggerOption, AgentTriggerState } from "./chat-agent-dropdown-core";
import { shouldReportCaret, type CaretReport } from "./chat-composer-core";
import { ChatAttachmentChips, type AttachmentChipFile } from "./chat-attachment-chips";
import { ChatComposerTab, type ChatComposerTabProps } from "./chat-composer-tab";
import type { MentionItem } from "./chat-mention-core";
import { ChatMentionPopover, mentionOptionId, nextMentionIndex } from "./chat-mention-popover";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

export type ChatComposerProps = {
  value: string;
  /** Receives the new text and the caret offset, which the `@` query tracks. */
  onChange: (value: string, caret: number) => void;
  onSubmit: (event: FormEvent) => void;
  textareaRef: (node: HTMLTextAreaElement | null) => void;
  placeholder: string;
  disabled: boolean;
  /**
   * The previous turn is still being scored, so the draft cannot be sent yet.
   * Drives `aria-busy` on the textarea, and nothing else.
   */
  scoring?: boolean;
  sendDisabled: boolean;
  sendDisabledTitle?: string;
  isStreaming?: boolean;
  onStop?: () => void;
  thinking?: { enabled: boolean; onToggle: () => void };
  /** Leading `+` menu, supplied by the route so it keeps its upload wiring. */
  addMenu: ReactNode;
  agent: {
    state: AgentTriggerState;
    options: AgentTriggerOption[];
    selectedAgentId: string;
    onSelect: (id: string) => void;
    onBrowseAll: () => void;
    onOpenSettings: () => void;
  };
  attachments: { files: AttachmentChipFile[]; onRemove: (id: string) => void };
  tab: Omit<ChatComposerTabProps, "mentionCount">;
  mentions: {
    items: MentionItem[];
    /** Fired with the resolved mention when the user accepts a row. */
    onAccept: (item: MentionItem) => void;
    /** Live mention count, for the tab's transient affix. */
    liveCount: number;
    /** The active `@` query, or null. The route derives it via `mentionQueryAt`. */
    query: string | null;
  };
};

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  textareaRef,
  placeholder,
  disabled,
  scoring,
  sendDisabled,
  sendDisabledTitle,
  isStreaming,
  onStop,
  thinking,
  addMenu,
  agent,
  attachments,
  tab,
  mentions,
}: ChatComposerProps) {
  const { t } = useTranslation("common");
  const cardRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [composing, setComposing] = useState(false);

  const popoverOpen = mentions.query !== null && !dismissed;

  /**
   * The row a screen reader should read out as the arrows move. Focus never
   * leaves the textarea - the popover's buttons are never tabbed to - so the
   * textarea is a combobox and this is the only channel AT has for the list.
   * Wrapped into range for the same reason the accept handler is.
   */
  const activeOptionId =
    popoverOpen && mentions.items.length > 0
      ? mentionOptionId(listboxId, nextMentionIndex(activeIndex, 0, mentions.items.length))
      : undefined;

  // A new query is a new list: reopen it and start at the top. Escape's
  // dismissal therefore lasts only until the query changes, which is what lets
  // one more keystroke bring the list back.
  useEffect(() => {
    setActiveIndex(0);
    if (mentions.query !== null) setDismissed(false);
  }, [mentions.query]);

  /**
   * Report the caret with every value, not just on edits: the active `@` query
   * is derived from the caret, so clicking or arrowing out of a mention span
   * has to close the popover the same way typing a space does.
   *
   * The four handlers below overlap - one keystroke fires `change`, `select`
   * and `keyUp` - so the repeats are dropped and only a real move is pushed
   * into the route. See `shouldReportCaret` for the measured cost.
   */
  const lastReport = useRef<CaretReport | null>(null);
  const reportCaret = (el: HTMLTextAreaElement) => {
    const next = { value: el.value, caret: el.selectionStart ?? 0 };
    if (!shouldReportCaret(lastReport.current, next)) return;
    lastReport.current = next;
    onChange(next.value, next.caret);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Only claim keys the popover can act on. An open-but-empty list still
    // lets Enter send, since there is nothing there to accept.
    if (popoverOpen && mentions.items.length > 0 && !composing && !isImeComposing(e)) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => nextMentionIndex(i, 1, mentions.items.length));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => nextMentionIndex(i, -1, mentions.items.length));
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        // Wrap the index into range with a zero step: the list can shrink
        // under a query that never changed (the dataroom loading in, say),
        // and the reset effect only fires on a new query.
        mentions.onAccept(mentions.items[nextMentionIndex(activeIndex, 0, mentions.items.length)]);
        return;
      }
    }
    if (e.key === "Escape" && popoverOpen) {
      e.preventDefault();
      setDismissed(true);
      return;
    }
    // Enter sends, Shift+Enter inserts a newline, and an IME-commit Enter does neither.
    if (e.key === "Enter" && !e.shiftKey && !composing && !isImeComposing(e)) {
      e.preventDefault();
      if (!sendDisabled) e.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <div className="w-full">
      {/* The card gets its own stacking context so the tab, a later sibling,
          passes behind its bottom edge instead of over it (design §2.1).

          The padding lives here rather than on the form so the card's padding
          box is a real box: the mention popover left-aligns to it (design
          §5.2), and Flyout reads that inset off this element. */}
      <div
        ref={cardRef}
        data-tour="chat-composer"
        className="relative z-10 w-full rounded-[20px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-primary)] p-[20px] shadow-elevation-1"
      >
        <form onSubmit={onSubmit} className="flex w-full flex-col gap-[8px]">
          <ChatAttachmentChips files={attachments.files} onRemove={attachments.onRemove} />
          {/* Holds the empty composer at one text row's height while the
              textarea autosizes from `rows={1}`. */}
          <div className="flex min-h-[36px] w-full items-start gap-[8px]">
            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              onChange={(e) => reportCaret(e.currentTarget)}
              onKeyDown={handleKeyDown}
              onKeyUp={(e) => reportCaret(e.currentTarget)}
              onClick={(e) => reportCaret(e.currentTarget)}
              onSelect={(e) => reportCaret(e.currentTarget)}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={() => setComposing(false)}
              disabled={disabled}
              placeholder={placeholder}
              // A placeholder is not a reliable accessible name, and this one
              // changes with the agent; the label stays put.
              aria-label={t("chat.composer.messageAriaLabel")}
              // Scoring blocks sending but never composing, so the textarea
              // stays enabled and only reports itself busy.
              aria-busy={scoring || undefined}
              // The `@` list makes this a combobox for as long as it is mounted.
              // The role is not toggled with the list: a role that appears and
              // disappears is worse for AT than one that is always announced
              // with `aria-expanded="false"`.
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={popoverOpen}
              aria-controls={popoverOpen ? listboxId : undefined}
              aria-activedescendant={activeOptionId}
              className="min-w-0 w-full resize-none bg-transparent py-[4px] text-paragraph font-medium leading-[1.5] text-[var(--text-primary)] placeholder:text-[var(--bg-elevated)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
            />
          </div>

          <div className="flex w-full items-center gap-[4px]">
            {addMenu}
            <span
              className="mx-[4px] h-[16px] w-px shrink-0 bg-[var(--border-subtle)]"
              aria-hidden
            />
            <ChatAgentDropdown {...agent} />
            <div className="flex-1" />
            {thinking?.enabled ? (
              <span className="min-w-0 truncate text-small leading-[16px] text-[var(--text-muted)]">
                {t("chat.composer.thinkingHint")}
              </span>
            ) : null}
            {thinking ? (
              <Tooltip label={t("chat.composer.thinkingTooltip")}>
                <button
                  type="button"
                  onClick={thinking.onToggle}
                  aria-pressed={thinking.enabled}
                  aria-label={t("chat.composer.thinking")}
                  className={cn(
                    "flex size-[32px] shrink-0 items-center justify-center rounded-[10px] p-[6px] transition-[background-color,color] duration-base ease-out focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                    thinking.enabled
                      ? "bg-[var(--bg-elevated)] text-[var(--accent-orange)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]",
                  )}
                >
                  <Brain className="size-[18px] shrink-0" strokeWidth={2} aria-hidden />
                </button>
              </Tooltip>
            ) : null}
            {isStreaming && onStop ? (
              <Tooltip key="stop" label={t("chat.composer.stop")}>
                <button
                  type="button"
                  onClick={onStop}
                  aria-label={t("chat.composer.stop")}
                  className="flex size-[32px] shrink-0 items-center justify-center rounded-[10px] p-[6px] bg-[var(--bg-elevated)] text-[var(--text-primary)] transition-[background-color,transform] duration-base ease-out hover:bg-[var(--bg-tertiary)] active:scale-[0.94] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <Square className="size-[14px] shrink-0" fill="currentColor" strokeWidth={2} aria-hidden />
                </button>
              </Tooltip>
            ) : (
              <Tooltip key="send" label={sendDisabledTitle}>
                <button
                  type="submit"
                  disabled={sendDisabled}
                  // The arrow is decorative, so without this the button announces
                  // as an unnamed "button".
                  aria-label={t("chat.composer.send")}
                  className={cn(
                    // 10px is `--radius-md`, the radius the `+` trigger and the
                    // agent trigger beside it use. Three 32px controls in one row
                    // carried three different radii until browser QA saw them.
                    "flex size-[32px] shrink-0 items-center justify-center rounded-[10px] p-[6px] transition-[background-color,transform] duration-base ease-out disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                    sendDisabled
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "bg-[var(--accent-orange)] text-[var(--text-inverse)] hover:brightness-110 active:scale-[0.94]",
                  )}
                >
                  <ArrowUp className="size-5 shrink-0" strokeWidth={2} aria-hidden />
                </button>
              </Tooltip>
            )}
          </div>
        </form>

        {/* Anchored to the card, an ancestor of this popover, and able to mount
            already open. Flyout's layout pass measures a null anchor in that
            arrangement, because React attaches a parent's ref only after its
            children's layout effects; its passive second pass is what places
            this one commit later. Do not remove that pass. */}
        <ChatMentionPopover
          open={popoverOpen}
          items={mentions.items}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onAccept={mentions.onAccept}
          anchorRef={cardRef}
          listboxId={listboxId}
        />
      </div>

      <ChatComposerTab {...tab} mentionCount={mentions.liveCount} />
    </div>
  );
}
