// Presentational: the messages are built by `buildCheckMessages` and every
// side effect arrives as a callback. The one behavior that lives here is the
// auto-dismiss: hover or keyboard focus pauses the clock, because a pill with a
// button inside must not vanish mid-reach.

import { HelpCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Tooltip } from "~/components/ui/molecules/tooltip";

import type { CheckMessage } from "./canvas-check-messages-logic";
import type { PreflightState } from "./run-preflight";

export const CHECK_MESSAGES_DISMISS_MS = 8_000;

function ReadyHelp({ t }: { t: (key: string, fallback: string) => string }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="font-medium">{t("workflow.readyToRunMeans", "Ready to run means:")}</p>
      <ul className="flex list-disc flex-col gap-0.5 pl-4">
        <li>{t("workflow.triggerCanStart", "A trigger can start the workflow")}</li>
        <li>{t("workflow.allAgentsLinked", "All agents are linked and have an input")}</li>
        <li>{t("workflow.everyStepConnects", "Every step connects back to the trigger")}</li>
        <li>{t("workflow.validatorAccepted", "The validator accepted the graph")}</li>
      </ul>
      <p className="text-[var(--text-muted)]">
        {t("workflow.doesNotExecuteAgents", "Does not execute agents - runs can still fail while executing.")}
      </p>
    </div>
  );
}

const NOTE_STYLE = {
  backgroundColor: "var(--accent-yellow-tint)",
  borderColor: "color-mix(in srgb, var(--accent-yellow) 35%, transparent)",
  color: "var(--accent-dark-yellow)",
} as const;

const BLOCKING_NOTE_STYLE = {
  color: "var(--accent-red)",
  borderColor: "color-mix(in srgb, var(--accent-red) 35%, transparent)",
  backgroundColor: "color-mix(in srgb, var(--accent-red) 8%, var(--bg-primary))",
} as const;

const PILL_IN_CLASS = "motion-safe:animate-check-pill-in";

// The help icon sits centred in the 44px Ready to run pill (1px border, 4px
// padding, and the 34px Run button), 15px below the pill's top edge. Opening
// the tooltip that far out, plus the tooltip's usual 6px, keeps it clear of
// the pill it explains instead of covering the pill's top.
const READY_HELP_OFFSET = 15 + 6;

/**
 * The verdict of Check workflow, which floats just above the check button at
 * the bottom of the workflow editor's canvas: a green Ready to run pill with a
 * Run button, or a stack of findings. Red findings stop a run and amber ones
 * are advice; clicking a finding tied to a step moves the canvas to that step.
 *
 * The verdict clears itself after 8 seconds, so old advice never piles up on
 * the canvas, and hovering or focusing it holds it in place. Build `messages`
 * with `buildCheckMessages`, which caps the stack at five pills, and place
 * `WorkflowCheckDock` directly below.
 */
export function WorkflowCheckMessages({
  state,
  nonce,
  messages,
  onFocusNode,
  onRun,
}: {
  /** Where the check is. The verdict shows only once it is `ready` or `issues`. */
  state: PreflightState;
  /**
   * A number to increase on every check. A new value shows the verdict again
   * after it cleared, even when the result has not changed.
   */
  nonce: number;
  /** The pills to show, in order: the Ready to run pill, findings, or both. */
  messages: CheckMessage[];
  /** Called with a step's kind and id when the reader clicks a finding tied to that step. */
  onFocusNode: (kind: "trigger" | "agent" | "human" | "file_upload", id: string) => void;
  /** Called when the reader clicks Run on the Ready to run pill. */
  onRun: () => void;
}) {
  const { t } = useTranslation("common");
  const [dismissed, setDismissed] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    setDismissed(false);
  }, [nonce]);

  const settled = state === "ready" || state === "issues";
  useEffect(() => {
    if (!settled || dismissed || held) return;
    const t = window.setTimeout(() => setDismissed(true), CHECK_MESSAGES_DISMISS_MS);
    return () => window.clearTimeout(t);
    // `nonce` restarts the full 8s on a re-check that lands on the same verdict.
  }, [settled, dismissed, held, nonce]);

  if (!settled || dismissed || messages.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex max-w-full flex-col items-center gap-1.5"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setHeld(false);
      }}
    >
      {messages.map((m, i) => {
        const stagger = { animationDelay: `${i * 40}ms` } as const;
        if (m.kind === "ready") {
          return (
            <div
              key={m.key}
              className={`flex items-center gap-3 rounded-full border border-solid py-1 pl-4 pr-1 ${PILL_IN_CLASS}`}
              style={{
                ...stagger,
                backgroundColor: "var(--accent-green-tint)",
                borderColor: "color-mix(in srgb, var(--accent-green) 25%, transparent)",
              }}
            >
              <p className="text-[13px] font-medium text-[var(--accent-dark-green)]">
                {t("workflow.readyToRun", "Ready to run")}
              </p>
              <Tooltip
                side="top"
                sideOffset={READY_HELP_OFFSET}
                label={<ReadyHelp t={t} />}
                className="max-w-[280px] text-left leading-snug"
              >
                <button
                  type="button"
                  aria-label={t("workflow.whatReadyToRunMeans", "What ready to run means")}
                  className="flex items-center justify-center rounded-full text-[var(--accent-dark-green)]/70 transition-colors hover:text-[var(--accent-dark-green)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                >
                  <HelpCircle className="size-3.5" strokeWidth={2} aria-hidden />
                </button>
              </Tooltip>
              <button
                type="button"
                onClick={onRun}
                className="rounded-full border border-solid border-[var(--border-default)] bg-[var(--bg-primary)] px-3.5 py-1.5 text-[13px] font-medium leading-5 text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                {t("workflow.run", "Run")}
              </button>
            </div>
          );
        }
        const noteStyle = m.blocking ? BLOCKING_NOTE_STYLE : NOTE_STYLE;
        if (m.node != null) {
          const node = m.node;
          return (
            <Tooltip key={m.key} label={t("workflow.showOnCanvas", "Show on canvas")}>
              <button
                type="button"
                data-tone={m.blocking ? "error" : "info"}
                onClick={() => onFocusNode(node.kind, node.id)}
                className={`max-w-[600px] rounded-full border border-solid px-4 py-2 text-left text-[13px] font-medium leading-snug transition-shadow hover:shadow-[0px_4px_10px_rgba(0,0,0,0.08)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] ${PILL_IN_CLASS}`}
                style={{ ...stagger, ...noteStyle }}
              >
                {m.text}
              </button>
            </Tooltip>
          );
        }
        return (
          <p
            key={m.key}
            data-tone={m.blocking ? "error" : "info"}
            className={`max-w-[600px] rounded-full border border-solid px-4 py-2 text-left text-[13px] font-medium leading-snug ${PILL_IN_CLASS}`}
            style={{ ...stagger, ...noteStyle }}
          >
            {m.text}
          </p>
        );
      })}
    </div>
  );
}
