/**
 * The Home page header (design §4, LangSmith treatment) - a permanent block
 * with two states, not a banner that disappears.
 *
 * Both states share the same shape, which is the point: one big heading (an
 * uppercase kicker above it while onboarding),
 * and a horizontally scrollable rail of cards on the right.
 * Only the heading and the rail's contents change, so the page does not
 * restructure itself the day a user finishes onboarding.
 *
 *   - `onboarding` - `Welcome to Echo` over the four §4 steps. Each card
 *     opens on a miniature of the screen it leads to (home-setup-previews).
 *     Chat and the Dataroom are required and numbered, the step to do next in
 *     ink and the other in grey, with a progress bar over just those two;
 *     there is no `Hide`. A completed card keeps its place, faded and checked;
 *     `Create an agent` swaps to the waiting state while the only agents are
 *     still embedding anchor words.
 *   - `build` - the operator greeted by name, over one line of live workspace
 *     state, then the three things you make when nothing existing fits, each
 *     opening on the same miniature as its setup step. This
 *     replaces the steps once the required two are done, so the header
 *     slot keeps earning its space instead of leaving the page to open on
 *     `Action required`.
 *
 * v5 note: the build rail used to be the third row of `Start a task`. It moved
 * up here because it is the only *building* content that belongs above the fold,
 * and because `Start a task` is an executing zone - see §5.0's naming rule.
 */
import { ArrowUpRight, Check } from "lucide-react";
import { lazy, Suspense, useRef } from "react";
import { Link } from "react-router";

import {
  chatStartHref,
  greetingFor,
  attentionStatus,
  PREVIEW_H,
  PREVIEW_W,
  statusFacts,
  statusLine,
  type OnboardingStep,
  type OnboardingStepKey,
} from "~/components/home/home-core";
import { tr } from "~/lib/tr";
import { useElementWidth } from "~/lib/use-element-width";
import { cn } from "~/utils/cn";

// ─────────────────────────────────────────────────────────────────────────────
// Shared shell
// ─────────────────────────────────────────────────────────────────────────────

/**
 * One card for both rails. The 8px inset frames the screenshot; the copy under
 * it sits back on the rail's 16px edge.
 */
const CARD =
  "relative flex shrink-0 snap-start flex-col gap-3 rounded-[10px] border border-solid border-border-subtle bg-[var(--bg-primary)] p-2 pb-4";

/**
 * The rail's whole interaction language, in one string so both rails move
 * alike: the card lifts on hover and gives under the press.
 */
const CARD_HOVER =
  "group shadow-elevation-0 transition-[border-color,box-shadow,transform] duration-base ease-out hover:border-border-default hover:shadow-elevation-1 active:scale-[0.98] has-[:focus-visible]:shadow-[var(--shadow-focus)]";

/** Onboarding rail: four fixed-width cards, so the rail scrolls. */
const STEP_CARD = cn(CARD, "w-[220px]");
const STEP_CARD_LINK = cn(STEP_CARD, CARD_HOVER);

/**
 * Build rail: three cards that share the rail's width so all three sit on one
 * row without scrolling. The min-width is a floor, not a size - below it (narrow
 * viewports) the shared `overflow-x-auto` takes over and the rail scrolls rather
 * than crushing the cards.
 */
const BUILD_CARD_LINK = cn(CARD, CARD_HOVER, "min-w-[150px] flex-1");

/**
 * The screenshots render the real Dataroom and Agent Library cards, so they
 * load as their own chunk, after the page is up.
 */
const SetupStepPreviewStage = lazy(() => import("~/components/home/home-setup-previews"));

/**
 * The step's screenshot window. `inert` because the real cards inside carry
 * their own buttons and menus, which must not take focus or clicks here.
 *
 * The stage is drawn for a 202px window - the setup card's - and scaled to
 * whatever width the card gives it, so the narrower build cards show the same
 * picture smaller rather than cropped.
 */
export function SetupStepPreview({ step, className }: { step: OnboardingStepKey; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scale = useElementWidth(ref, PREVIEW_W) / PREVIEW_W;
  return (
    <div
      ref={ref}
      aria-hidden
      inert
      className={cn(
        "relative aspect-[202/112] w-full shrink-0 overflow-hidden rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]",
        className,
      )}
    >
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ width: PREVIEW_W, height: PREVIEW_H, transform: `scale(${scale})` }}
      >
        <Suspense fallback={null}>
          <SetupStepPreviewStage step={step} />
        </Suspense>
      </div>
    </div>
  );
}

/**
 * The link is an overlay rather than the card itself, the `LibraryCard`
 * pattern: the screenshot holds real cards whose buttons cannot sit in a link.
 */
function CardLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className="absolute inset-0 z-0 rounded-[10px] focus-visible:outline-none"
    />
  );
}

const KICKER_CLASS =
  "text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]";

function HeaderShell({
  kicker,
  title,
  subtitle,
  meta,
  scrolls = false,
  grid = false,
  children,
}: {
  /** Small uppercase line above the title; the build state has none. */
  kicker?: string;
  title: string;
  /** Live workspace state under the greeting; the onboarding state has none. */
  subtitle?: React.ReactNode;
  /** The progress bar in the onboarding state; nothing once done. */
  meta?: React.ReactNode;
  /** Onboarding only: its fixed-width cards overflow the column and scroll. */
  scrolls?: boolean;
  /**
   * Onboarding on the console + rail page: the cards share a grid instead of
   * scrolling - four across beside the title when they fit, then under it in
   * two columns, then one.
   */
  grid?: boolean;
  children: React.ReactNode;
}) {
  if (grid) {
    return (
      <header className="flex flex-wrap items-start gap-6">
        <div className="flex shrink-0 flex-col items-start gap-3 md:min-w-[240px]">
          {kicker ? <p className={KICKER_CLASS}>{kicker}</p> : null}
          <h1 className="whitespace-pre-line font-heading text-h5 text-[var(--text-primary)]">{title}</h1>
          {meta}
        </div>
        {/* Four 165px cards and their gaps is 696px; below that the grid
            halves, and below two it stacks. Halved, it stops at the onboarding
            card's own width so the screenshots never balloon. */}
        <div className="@container min-w-0 flex-[1_1_560px]">
          <div className="grid max-w-[464px] grid-cols-1 gap-3 @min-[342px]:grid-cols-2 @min-[696px]:max-w-none @min-[696px]:grid-cols-4">
            {children}
          </div>
        </div>
      </header>
    );
  }
  return (
    <header className="flex flex-col gap-6 md:flex-row md:items-start md:gap-6">
      <div className="flex shrink-0 flex-col items-start gap-3 md:min-w-[240px]">
        {kicker ? <p className={KICKER_CLASS}>{kicker}</p> : null}
        <h1 className="whitespace-pre-line font-heading text-h4 text-[var(--text-primary)]">
          {title}
        </h1>
        {subtitle ? (
          <p className="text-small text-[var(--text-secondary)]">{subtitle}</p>
        ) : null}
        {meta}
      </div>
      {/* The bleed is not spacing. `overflow-x: auto` forces `overflow-y` to
          `auto` as well, so this box clips everything painted outside its
          padding box - which is exactly where each card's hover shadow lives,
          and where the top and left of its ring hairline sits. The negative
          margin cancels the padding on all four sides, so the cards keep the
          position and size they had while 16px of ink can now paint.
          `scroll-pl-4` puts the snap edge back on the first card rather than
          on the new padding. A scrolling rail keeps no right bleed, so cards
          passing under its edge are cut on the page column, not 16px past it. */}
      <div
        className={cn(
          "-m-4 flex min-w-0 flex-1 snap-x scroll-pl-4 gap-3 overflow-x-auto p-4",
          scrolls && "mr-0 pr-0",
        )}
      >
        {children}
      </div>
    </header>
  );
}

function CardArrow({ className }: { className?: string }) {
  return (
    <ArrowUpRight
      className={cn(
        "ml-auto size-4 shrink-0 text-[var(--text-muted)] transition-[color,transform] duration-base ease-out group-hover:text-[var(--text-primary)] group-hover:translate-x-px group-hover:-translate-y-px",
        className,
      )}
      aria-hidden
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Build state (design §5.3, promoted to the header in v5)
// ─────────────────────────────────────────────────────────────────────────────

/** The three things you make when nothing existing fits. Copy resolves at render, in the viewer's language. */
function buildCards(documentCount: number): {
  to: string;
  title: string;
  subtitle: string;
  /** The setup step whose screenshot shows where the card leads. */
  preview: OnboardingStepKey;
}[] {
  return [
    {
      to: "/dataroom",
      title: tr("home.build.addFile.title", "Add a file"),
      // The retired v3 Knowledge card's doc count lives here.
      subtitle: tr("home.build.addFile.subtitle", {
        count: documentCount,
        defaultValue_one: "{{count}} document in your dataroom",
        defaultValue: "{{count}} documents in your dataroom",
      }),
      preview: "add-knowledge",
    },
    {
      to: "/agent-library/new",
      title: tr("home.build.create.title", "Create"),
      subtitle: tr("home.build.create.subtitle", "A chatbot or agent"),
      preview: "create-agent",
    },
    {
      to: "/workflow/new",
      title: tr("home.build.automate.title", "Automate"),
      subtitle: tr("home.build.automate.subtitle", "A multi-step workflow"),
      preview: "build-workflow",
    },
  ];
}

/** A setup card without the setup: the screenshot, then the title, its arrow and one line. */
function BuildCard({
  to,
  title,
  subtitle,
  preview,
}: {
  to: string;
  title: string;
  subtitle: string;
  preview: OnboardingStepKey;
}) {
  return (
    <div className={BUILD_CARD_LINK}>
      <CardLink to={to} label={`${title}. ${subtitle}`} />
      <div className="pointer-events-none relative flex flex-col gap-3">
        <SetupStepPreview step={preview} />
        <div className="flex flex-col gap-1 px-2">
          <div className="flex items-center gap-2">
            <span className="text-body font-medium text-[var(--text-primary)]">{title}</span>
            <CardArrow />
          </div>
          <span className="text-small text-[var(--text-secondary)]">{subtitle}</span>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Onboarding state (design §4)
// ─────────────────────────────────────────────────────────────────────────────

export function stepCopy(key: OnboardingStepKey): { title: string; description: string } {
  switch (key) {
    case "run-task":
      return {
        title: tr("home.setup.step.chat.title", "Start a chat"),
        description: tr("home.setup.step.chat.description", "Ask an agent a question"),
      };
    case "add-knowledge":
      return {
        title: tr("home.setup.step.file.title", "Add a file"),
        description: tr("home.setup.step.file.description", "Upload to the Dataroom"),
      };
    case "create-agent":
      return {
        title: tr("home.setup.step.agent.title", "Create an agent"),
        description: tr("home.setup.step.agent.description", "Agents are built per task"),
      };
    case "build-workflow":
      return {
        title: tr("home.setup.step.workflow.title", "Build a workflow"),
        description: tr("home.setup.step.workflow.description", "Automate a repeated task"),
      };
  }
}

/** The `data-tour` anchor on a setup card, which the setup spotlight points at. */
export function setupTourTarget(key: OnboardingStepKey): string {
  return `home-setup-${key}`;
}

/** The first required step still to do, which the spotlight and the accent both mark. */
export function nextRequiredStep(steps: readonly OnboardingStep[]): OnboardingStep | undefined {
  return steps.find((step) => step.required && !step.done);
}

export function stepHref(key: OnboardingStepKey, firstReadyAgentId: string | null): string {
  switch (key) {
    case "create-agent":
      return "/agent-library";
    case "add-knowledge":
      return "/dataroom";
    case "run-task":
      return chatStartHref(firstReadyAgentId);
    case "build-workflow":
      return "/workflow";
  }
}

/**
 * The step's place in setup, over its title: a number for the two required
 * steps - ink for the one to do next, grey for the other - and a quiet word for
 * the optional ones. The screenshot above says what the step is; this line only
 * says whether and when.
 */
function StepLabel({ step, number, next }: { step: OnboardingStep; number: number; next: boolean }) {
  return (
    <span className="flex items-center gap-2 text-small text-[var(--text-muted)]">
      {step.done ? (
        <span className="flex size-[18px] shrink-0 items-center justify-center rounded-full bg-[var(--bg-tertiary)] text-[var(--text-secondary)]">
          <Check className="size-3" strokeWidth={2.5} aria-hidden />
        </span>
      ) : step.required ? (
        <span
          className={cn(
            "flex size-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-medium leading-none tabular-nums",
            next
              ? "bg-[var(--text-primary)] text-[var(--text-inverse)]"
              : "bg-[var(--bg-tertiary)] text-[var(--text-secondary)]",
          )}
        >
          {number}
        </span>
      ) : null}
      {step.done
        ? tr("home.setup.done", "Done")
        : step.required
          ? tr("home.setup.required", "Required")
          : tr("home.setup.optional", "Optional")}
    </span>
  );
}

function StepCard({
  step,
  number,
  next,
  to,
  subtitle,
  fluid = false,
}: {
  step: OnboardingStep;
  number: number;
  next: boolean;
  /** Null renders a card that goes nowhere: done, or waiting on an agent. */
  to: string | null;
  subtitle: React.ReactNode;
  /** Takes its grid cell's width instead of the scrolling rail's fixed 220px. */
  fluid?: boolean;
}) {
  const copy = stepCopy(step.key);
  const body = (
    <>
      <SetupStepPreview step={step.key} className={cn(step.done && "opacity-50 grayscale")} />
      <div className="flex flex-col gap-2 px-2">
        <div className="flex items-center gap-2">
          <StepLabel step={step} number={number} next={next} />
          {to ? <CardArrow /> : null}
        </div>
        <div className="flex flex-col gap-1">
          <span
            className={cn(
              "text-body font-medium",
              step.done ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]",
            )}
          >
            {copy.title}
          </span>
          <span className="text-small text-[var(--text-secondary)]">{subtitle}</span>
        </div>
      </div>
    </>
  );
  const width = fluid && "w-auto min-w-0";
  if (!to) return <div className={cn(STEP_CARD, width)}>{body}</div>;
  // Spelled out because the label row and the title stack would otherwise run
  // together when read: "2Required Add a fileUpload to the Dataroom".
  const place = step.required
    ? tr("home.setup.stepRequired", "Step {{n}}, required", { n: number })
    : tr("home.setup.optional", "Optional");
  return (
    <div className={cn(STEP_CARD_LINK, width)} data-tour={setupTourTarget(step.key)}>
      <CardLink to={to} label={`${place}: ${copy.title}. ${copy.description}`} />
      <div className="pointer-events-none relative flex flex-col gap-3">{body}</div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────

export type HomeHeaderProps = {
  /**
   * `onboarding` until the required steps (Chat, the Dataroom) are done;
   * `build` after. Setup cannot be hidden.
   */
  mode: "onboarding" | "build";
  steps: OnboardingStep[];
  requiredDoneCount: number;
  requiredCount: number;
  /** Non-null while no agent is ready but one is preparing → §4 waiting state. */
  waitingAgentName: string | null;
  /** First ready chat agent, for "Run your first task". */
  firstReadyAgentId: string | null;
  documentCount: number;
  /** Viewer's first name, for the build-state greeting. Null renders the bare salutation. */
  firstName: string | null;
  /**
   * The viewer's local hour, 0-23, or null on a first visit before their
   * timezone is known - which greets them with a timeless `Welcome back`
   * instead of a guess. See `greetingFor` in home-core, and `TZ_OFFSET_COOKIE`
   * in ~/lib/tz.
   */
  hour: number | null;
  readyAgentCount: number;
  workflowCount: number;
  attentionCount: number;
  /** Opens the review panel on the first row; the attention count becomes its button. */
  onOpenAttention?: () => void;
  /**
   * Build mode only: the greeting alone, on one line, with no status line and
   * no build cards (the console + rail page, whose rail offers those actions).
   */
  greetingOnly?: boolean;
  /** Onboarding only: setup cards in a responsive grid, never a scrolling strip (the console + rail page). */
  setupGrid?: boolean;
};

export function HomeHeader({
  mode,
  steps,
  requiredDoneCount,
  requiredCount,
  waitingAgentName,
  firstReadyAgentId,
  documentCount,
  firstName,
  hour,
  readyAgentCount,
  workflowCount,
  attentionCount,
  onOpenAttention,
  greetingOnly = false,
  setupGrid = false,
}: HomeHeaderProps) {
  if (mode === "build" && greetingOnly) {
    return (
      <header>
        <h1 className="font-heading text-h5 text-[var(--text-primary)]">
          {greetingFor(hour, firstName, { oneLine: true })}
        </h1>
      </header>
    );
  }
  if (mode === "build") {
    return (
      <HeaderShell
        title={greetingFor(hour, firstName)}
        subtitle={
          attentionCount > 0 && onOpenAttention ? (
            // Its own line: wrapped onto the facts it read as a dangling "·".
            <span className="flex flex-col items-start gap-2">
              <span>{statusFacts({ readyAgentCount, workflowCount }).join(" · ")}</span>
              <button
                type="button"
                onClick={onOpenAttention}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-yellow-tint)] px-2 py-px align-baseline text-small font-medium text-[var(--accent-dark-yellow)] transition-[filter] duration-fast ease-out hover:brightness-95 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
              >
                <span aria-hidden className="size-1.5 rounded-full bg-[var(--accent-yellow)]" />
                {attentionStatus(attentionCount)}
              </button>
            </span>
          ) : (
            statusLine({ readyAgentCount, workflowCount, attentionCount })
          )
        }
      >
        {buildCards(documentCount).map(({ to, title, subtitle, preview }) => (
          <BuildCard key={to} to={to} title={title} subtitle={subtitle} preview={preview} />
        ))}
      </HeaderShell>
    );
  }

  const nextKey = nextRequiredStep(steps)?.key;
  const required = steps.filter((step) => step.required);

  return (
    <HeaderShell
      kicker={tr("home.setup.kicker", "Let's get started")}
      title={tr("home.setup.welcome", "Welcome to Echo")}
      scrolls={!setupGrid}
      grid={setupGrid}
      meta={
        <>
          <div className="flex items-center gap-2">
            {/* One segment per required step, filled left to right - a bar
                reads as distance covered where dots only read as a count. */}
            <div className="flex items-center gap-1" aria-hidden>
              {required.map((step, i) => (
                <span
                  key={step.key}
                  className={cn(
                    "h-1 w-6 rounded-full",
                    // The empty track sits well below the filled one: two
                    // close greys read as a full bar at 0 of 2.
                    i < requiredDoneCount ? "bg-[var(--text-primary)]" : "bg-[var(--border-default)]",
                  )}
                />
              ))}
            </div>
            <span className="text-small text-[var(--text-muted)]">
              {tr("home.setup.progress", "{{done}} of {{total}} required", {
                done: requiredDoneCount,
                total: requiredCount,
              })}
            </span>
          </div>
          <p className="text-small text-[var(--text-secondary)]">
            {tr("home.setup.hint", "Start a chat and add a file to finish setup.")}
          </p>
        </>
      }
    >
      {steps.map((step, index) => {
        const waiting = step.key === "create-agent" && !step.done && waitingAgentName !== null;
        return (
          <StepCard
            key={step.key}
            step={step}
            number={index + 1}
            next={step.key === nextKey}
            to={step.done || waiting ? null : stepHref(step.key, firstReadyAgentId)}
            fluid={setupGrid}
            subtitle={
              waiting ? (
                // A pulsing dot says "in progress" faster than any sentence,
                // which lets the copy shrink to the one fact that matters.
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className="size-1.5 shrink-0 rounded-full bg-[var(--accent-yellow)] motion-safe:animate-pulse"
                  />
                  {tr("home.setup.preparing", "Preparing {{name}}", { name: waitingAgentName })}
                </span>
              ) : (
                stepCopy(step.key).description
              )
            }
          />
        );
      })}
    </HeaderShell>
  );
}
