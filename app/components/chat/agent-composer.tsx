/**
 * AgentComposer — the shared composer chrome for the Agent page's per-step inputs
 * (four-step design §4, D2, §13.6). One frame, three jobs:
 *
 *  - **`prompt-builder`** (Step 1) — the prose chat that refines the system prompt + anchors.
 *    Wired here to the existing agent-chat submit; behavior is identical to the inline form it
 *    replaces, just extracted so every step reads as one workspace rather than three bolt-ons.
 *  - **`tester`** (Step 2 — Task 4) — run/compare a probe prompt against the agent.
 *
 * The leaves (Tasks 4/6) consume this by passing their own `variant` + `placeholder` +
 * `slotStart` (e.g. a "Save as golden case" affordance); the chrome — rounded card, send
 * button states, disabled affordances, accessibility — stays shared. This is intentionally a
 * **controlled, presentational** component: it owns no message state, only the input value.
 */
import type { FormEvent, ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

export type AgentComposerVariant = "prompt-builder" | "tester";

/** Per-variant copy + affordance defaults. Kept here so the leaves inherit a consistent voice. */
const VARIANT_META: Record<
  AgentComposerVariant,
  { placeholder: string; ariaLabel: string; sendLabel: string; lineHeightPx: number; textClass: string }
> = {
  "prompt-builder": {
    placeholder: "Describe the agent you want to build, and I'll draft the prompt…",
    ariaLabel: "Message to Prompt Builder",
    sendLabel: "Send",
    lineHeightPx: 20,
    textClass: "text-small font-normal leading-[1.45]",
  },
  tester: {
    placeholder: "Type a prompt to test against the agent…",
    ariaLabel: "Probe prompt for the golden-set tester",
    sendLabel: "Run probe",
    lineHeightPx: 24,
    textClass: "text-body font-normal leading-[1.5]",
  },
};

export interface AgentComposerProps {
  variant: AgentComposerVariant;
  value: string;
  onChange: (value: string) => void;
  /** Submit handler. Receives the form event so callers can `preventDefault` consistently. */
  onSubmit: (event: FormEvent) => void;
  /** Disables the input and send button (read-only state, or while the caller is busy). */
  disabled?: boolean;
  /** Show the inline spinner beside Send, for example while a reply streams. It does not disable the composer. */
  busy?: boolean;
  /** Override the variant's default placeholder. */
  placeholder?: string;
  /** Leading controls inside the composer, such as a "Save as golden case" button on the tester. */
  slotStart?: ReactNode;
  /** Helper line beneath the card. */
  caption?: ReactNode;
  /** Title on the send button when it's disabled (explains why). */
  disabledSendTitle?: string;
}

// Auto-grow textarea: line-height × rows (prompt-builder uses 13px / 20px line height).
const MIN_LINES = 2;
const MAX_LINES = 10;

export function AgentComposer({
  variant,
  value,
  onChange,
  onSubmit,
  disabled = false,
  busy = false,
  placeholder,
  slotStart,
  caption,
  disabledSendTitle,
}: AgentComposerProps) {
  const { t } = useTranslation("common");
  const meta = VARIANT_META[variant];
  const translatedPlaceholder = variant === "prompt-builder"
    ? t("chat.composer.promptBuilderPlaceholder", meta.placeholder)
    : t("chat.composer.testerPlaceholder", meta.placeholder);
  const translatedAriaLabel = variant === "prompt-builder"
    ? t("chat.composer.promptBuilderAriaLabel", meta.ariaLabel)
    : t("chat.composer.testerAriaLabel", meta.ariaLabel);
  const translatedSendLabel = variant === "prompt-builder"
    ? t("chat.composer.send", meta.sendLabel)
    : t("chat.composer.runProbe", meta.sendLabel);
  const minHeightPx = MIN_LINES * meta.lineHeightPx;
  const maxHeightPx = MAX_LINES * meta.lineHeightPx;
  const canSend = !disabled && !busy && value.trim().length > 0;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [composing, setComposing] = useState(false);

  // Auto-grow: reset to auto on each input so scrollHeight reflects actual content,
  // then clamp between MIN and MAX height.
  const handleInput = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(Math.max(el.scrollHeight, minHeightPx), maxHeightPx)}px`;
  }, [minHeightPx, maxHeightPx]);

  useEffect(() => {
    if (!value) {
      const el = textareaRef.current;
      if (el) el.style.height = `${minHeightPx}px`;
    }
  }, [value, minHeightPx]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.key === "Enter" && !e.shiftKey && !composing && !isImeComposing(e)) {
        e.preventDefault();
        if (canSend) {
          e.currentTarget.form?.requestSubmit();
        }
      }
    },
    [canSend, composing],
  );

  return (
    <div className="w-full">
      <div className="rounded-[14px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-2 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
        <form onSubmit={onSubmit} className="flex w-full flex-col gap-1 px-1.5 pt-1">
          <div className="flex w-full items-start">
            <textarea
              ref={textareaRef}
              rows={MIN_LINES}
              value={value}
              onChange={(e) => {
                onChange(e.target.value);
                requestAnimationFrame(handleInput);
              }}
              onInput={handleInput}
              onKeyDown={handleKeyDown}
              onCompositionStart={() => setComposing(true)}
              onCompositionEnd={() => setComposing(false)}
              placeholder={placeholder ?? translatedPlaceholder}
              disabled={disabled}
              aria-busy={busy || undefined}
              className={`min-w-0 w-full resize-none overflow-y-auto bg-transparent px-1 py-1.5 text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-70 ${meta.textClass}`}
              style={{ minHeight: `${minHeightPx}px`, maxHeight: `${maxHeightPx}px`, height: `${minHeightPx}px` }}
              aria-label={translatedAriaLabel}
            />
          </div>
          <div className="flex w-full items-center gap-1 pb-0.5">
            <div className="flex min-w-0 flex-1 items-center gap-1.5">{slotStart}</div>
            <div className="flex shrink-0 items-center gap-1.5">
              {busy ? (
                <Lucide.Loader2 className="size-4 shrink-0 animate-spin text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
              ) : null}
              <Tooltip label={!canSend ? disabledSendTitle : undefined}>
                <button
                  type="submit"
                  disabled={!canSend}
                  className={`flex size-8 shrink-0 items-center justify-center rounded-[10px] transition-[background-color,transform] duration-base ease-out disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                    canSend
                      ? "bg-[var(--accent-orange)] text-[var(--text-inverse)] hover:brightness-110 active:scale-[0.94]"
                      : "bg-[var(--bg-tertiary)] text-[var(--text-disabled)]"
                  }`}
                  aria-label={translatedSendLabel}
                >
                  <Lucide.ArrowUp className="size-[18px] shrink-0" strokeWidth={2.25} aria-hidden />
                </button>
              </Tooltip>
            </div>
          </div>
        </form>
      </div>
      {caption ? (
        <p className="mt-2 text-center text-[11px] font-medium leading-4 text-[var(--text-muted)]">
          {caption}
        </p>
      ) : null}
    </div>
  );
}
