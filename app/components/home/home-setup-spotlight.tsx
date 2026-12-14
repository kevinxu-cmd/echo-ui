/**
 * Setup prompt on Home: until Chat and the Dataroom are done, every visit to
 * Home spotlights the next required setup card. It never leaves the page on
 * its own; the user goes when they press the primary action. "Not yet", Escape
 * or a click elsewhere on the page stands it down for this visit only; it comes
 * back on the next one, because setup is required.
 *
 * Same spotlight as the page tours (`~/components/ui/organisms/spotlight`), but
 * not a `Tour`: there is no Skip, and the primary action leaves the page.
 * Nothing renders on the server, so it cannot cause a hydration mismatch.
 */
import * as RadixPopover from "@radix-ui/react-popover";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

import { nextRequiredStep, setupTourTarget, stepHref } from "~/components/home/home-header";
import type { OnboardingStep } from "~/components/home/home-core";
import { Button } from "~/components/ui/atoms/button";
import { Popover, PopoverContent } from "~/components/ui/molecules/popover";
import { SpotlightDim, findTourAnchor, useSpotlightRect } from "~/components/ui/organisms/spotlight";
import { cn } from "~/utils/cn";

/** Lets Home's entrance cascade settle before the dim lands. */
const START_DELAY_MS = 600;
const START_RETRY_MS = 250;
const START_MAX_TRIES = 20;

export function HomeSetupSpotlight({
  steps,
  firstReadyAgentId,
}: {
  steps: OnboardingStep[];
  firstReadyAgentId: string | null;
}) {
  const { t } = useTranslation("common");
  const navigate = useNavigate();
  const titleId = useId();
  const goRef = useRef<HTMLButtonElement>(null);
  const next = nextRequiredStep(steps);
  const required = steps.filter((step) => step.required);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const spotlight = useSpotlightRect(dismissed ? null : anchor);
  const href = next ? stepHref(next.key, firstReadyAgentId) : null;

  useEffect(() => {
    if (!next) return;
    let tries = 0;
    let timer: number;
    const tryStart = () => {
      const el = findTourAnchor(setupTourTarget(next.key));
      if (el) setAnchor(el);
      else if (++tries < START_MAX_TRIES) timer = window.setTimeout(tryStart, START_RETRY_MS);
    };
    timer = window.setTimeout(tryStart, START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [next]);

  const showing = !dismissed && anchor !== null && spotlight !== null && href !== null;

  const standDown = useCallback(() => setDismissed(true), []);

  if (!showing || !next) return null;

  const position = required.indexOf(next) + 1;
  const copy =
    next.key === "run-task"
      ? {
          title: t("home.setup.chat.title", "Start with a question"),
          body: t(
            "home.setup.chat.body",
            "Two short steps finish setup. First, ask an agent anything. Chat shows you around on the way.",
          ),
          cta: t("home.setup.chat.cta", "Start in Chat"),
        }
      : {
          title: t("home.setup.dataroom.title", "Now add a file"),
          body: t(
            "home.setup.dataroom.body",
            "Upload one document your team uses, like a rate sheet or a process doc. Agents answer from the Dataroom.",
          ),
          cta: t("home.setup.dataroom.cta", "Open the Dataroom"),
        };

  return (
    <>
      <SpotlightDim {...spotlight} />
      <Popover open>
        <RadixPopover.Anchor virtualRef={{ current: anchor }} />
        <PopoverContent
          side="bottom"
          align="start"
          sideOffset={12}
          collisionPadding={16}
          role="dialog"
          aria-labelledby={titleId}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            goRef.current?.focus();
          }}
          onEscapeKeyDown={standDown}
          // A click elsewhere is the user getting on with the page: the prompt
          // steps aside rather than sitting over what they reached for.
          onInteractOutside={standDown}
          className="z-[51] flex w-[320px] flex-col gap-3 p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
              {t("home.setup.stepOf", "Setup · step {{current}} of {{total}}", {
                current: position,
                total: required.length,
              })}
            </span>
            <div className="flex items-center gap-1" aria-hidden>
              {/* The step you are on is ink; every other one is the quiet track. */}
              {required.map((step) => (
                <span
                  key={step.key}
                  className={cn(
                    "h-1 w-4 rounded-full",
                    step === next ? "bg-[var(--text-primary)]" : "bg-[var(--border-default)]",
                  )}
                />
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-body font-medium text-[var(--text-primary)]">
              {copy.title}
            </h2>
            <p className="text-small text-[var(--text-secondary)]">{copy.body}</p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <Button variant="secondary" size="xs" onClick={standDown} className="-ml-2">
              {t("home.setup.notYet", "Not yet")}
            </Button>
            <div className="flex-1" />
            <Button ref={goRef} size="sm" onClick={() => navigate(href)}>
              {copy.cta}
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </>
  );
}
