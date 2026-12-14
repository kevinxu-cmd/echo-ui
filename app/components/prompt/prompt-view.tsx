/**
 * A prompt is two things at once: a document you read, and a text artifact you
 * copy into your own agent. Rendering only the first loses the exact bytes;
 * rendering only the second makes `##` and `**` literal noise on a page a buyer
 * is meant to read. So the card shows the document and keeps the source one
 * click away, which is what the toggle in its corner is for.
 *
 * It lives in `components/prompt` rather than under any one feature, so every
 * surface that renders a prompt shares it and none of them owns the others.
 * Today the prompt builder's chat stream renders the prompts it proposes through
 * `PromptMarkdown`; no page renders `PromptView` yet.
 *
 * The view owns the card and the control, and deliberately no heading: a host
 * that shows one per step, or inside a section with its own heading, already
 * says what the prompt is. Anything the host should decide - the heading, the
 * clip, the disclosure button under it - stays with the host.
 */

import { CodeXml, Eye } from "lucide-react";
import { useState, type ReactNode, type RefObject } from "react";
import ReactMarkdown from "react-markdown";

import { cn } from "~/utils/cn";

/**
 * The markdown styling for PROMPT content, the same one the prompt builder's
 * chat has used since it shipped. It lives here rather than in the route so
 * that every surface that renders a prompt shares one rule instead of
 * lookalike copies that drift.
 *
 * No remark or rehype plugin is configured anywhere in this app, so this is
 * CommonMark: headings, emphasis, lists, code, links. No GFM tables. That is
 * the right ceiling for a prompt, and adding a plugin here would silently
 * change what the builder renders too.
 *
 * A fenced block is `0.92em`, not the `11px` it used to be. Those were the same
 * number - 0.92 x the 12px this rendered at - so the px value was the ratio
 * inline `code` states directly, written out against a size that has since
 * moved. Left pinned it would sit at 0.79em of the prose around it and read as
 * a different, smaller thing than the `code` on the line above it.
 */
export const PROMPT_MARKDOWN_BASE =
  "[&_a]:break-words [&_a]:underline [&_code]:rounded [&_code]:bg-[var(--bg-tertiary)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:tracking-mono [&_code]:text-[0.92em] [&_ol]:list-decimal [&_ol]:pl-5 [&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-solid [&_pre]:border-[var(--border-subtle)] [&_pre]:bg-[var(--bg-primary)] [&_pre]:p-2 [&_pre]:font-mono [&_pre]:tracking-mono [&_pre]:text-[0.92em] [&_ul]:list-disc [&_ul]:pl-5";

/**
 * The level of the nearest heading above this prompt, so the document's own
 * headings render one below it. Rendered at their literal level instead, a
 * prompt's `##` sections would come out as siblings of the block that contains
 * them, and somebody navigating by heading would walk out of a workflow step's
 * prompt straight into the next section without ever being told they had
 * entered one.
 *
 * Two defaults would be wrong here, so it is a prop. A host whose block sits
 * under an `h2` takes the default; the prompt builder renders into a chat
 * stream whose nearest heading is the shell's `h1`, and passes 1. A default of
 * 2 covers the common case without pretending the uncommon one does not exist.
 */
const DEFAULT_HOST_HEADING_LEVEL = 2;

export type HostHeadingLevel = 1 | 2 | 3 | 4 | 5;

function documentHeadingTag(hostLevel: HostHeadingLevel, depth: number) {
  // Floored at h6, which is as deep as HTML goes.
  return `h${Math.min(hostLevel + depth, 6)}` as "h2" | "h3" | "h4" | "h5" | "h6";
}

function DocumentHeading({
  hostLevel,
  depth,
  className,
  children,
}: {
  hostLevel: HostHeadingLevel;
  depth: number;
  className: string;
  children: ReactNode;
}) {
  const Tag = documentHeadingTag(hostLevel, depth);
  return <Tag className={className}>{children}</Tag>;
}

/**
 * Renders prompt markdown. Color is inherited on purpose, so the same block
 * reads correctly inside a chat turn, a card and a list row without any of
 * them having to override it.
 */
export function PromptMarkdown({
  text,
  className = "",
  hostHeadingLevel = DEFAULT_HOST_HEADING_LEVEL,
}: {
  text: string;
  className?: string;
  hostHeadingLevel?: HostHeadingLevel;
}) {
  if (!text.trim()) return null;
  /*
    No `tracking-*` utility of its own. The route this was extracted from
    carried `tracking-tight`, a raw Tailwind value in an app whose rule is that
    letter spacing comes from a token, and extracting the styling promoted one
    route's exception into a shared primitive.

    `tracking-body` is the token that governs body copy, and `text-body`
    already pairs it: `--text-body--letter-spacing` is `var(--tracking-body)`.
    Naming it again here would only restate what the size token carries, so the
    class is dropped rather than swapped. `--tracking-body` is itself commented
    out in the `@theme` block, which is the app-wide decision that body copy
    tracks at the font's own default - so a prompt now sets the same letter
    spacing as every other body surface instead of running 0.025em tighter than
    all of them.

    `text-body` (14px), not the `text-small` (12px) this shipped at. A prompt is
    the longest thing on a listing and the one a buyer reads to decide, not a
    caption they skim, and 12px is the app's size for captions. It stops at
    `text-body` rather than `text-paragraph` (16px) for two reasons: 16px is
    what the listing's own blurb renders at, and a prompt matching the page's
    one-sentence claim inverts which of them is the argument; and this is a
    shared primitive, so the prompt builder's chat column would take the same
    16px into a much narrower measure.

    The heading map below is a real ladder rather than a weight change, and it
    did not start that way: `#` sat one size above the prose and `##` down were
    all the prose size carrying weight, so a document's sections - the four
    `##` blocks every agent prompt in this catalog is written in - were bold
    paragraphs. At the length these run to, a reader scanning for "Scope" had
    nothing but weight to find it by, and `##` and `###` were literally
    indistinguishable: same size, same weight, differing only in the margin
    above them.

    So each level now takes its own size down to `###`, and `####` and deeper
    drop to medium, which is as far as this ladder can go before the levels
    stop reading apart inside a card:

        #     18px semibold   one above the blurb, and the document's title
        ##    16px semibold   a section - the level prompts are actually written in
        ###   14px semibold   the prose size, carrying weight
        ####  14px medium     and below

    `#` lands on `text-h7`, the app's smallest heading token, rather than on a
    hand-written 18px: it brings `--tracking-heading` with it, which is what
    every other heading in the product is set at.

    The space above a heading moved with the size, and is the other half of the
    hierarchy. It was `mt-2` for `#` and `##` alike - 8px, against the 6px a
    paragraph already keeps from its neighbour - so a section boundary was
    2px of extra air and nothing else. It is now proportional to the level:
    24 / 20 / 16 / 12, which is what makes a `##` read as the start of
    something rather than as a bold line in the middle of it. `first:mt-0` on
    every level, so none of it applies to a document's opening heading, which
    has the card's own padding above it.
  */
  return (
    <div className={`${PROMPT_MARKDOWN_BASE} min-w-0 text-body leading-[1.5] text-inherit ${className}`.trim()}>
      <ReactMarkdown
        components={{
          h1: ({ children }) => (
            <DocumentHeading hostLevel={hostHeadingLevel} depth={1} className="mt-6 text-h7 font-semibold first:mt-0">
              {children}
            </DocumentHeading>
          ),
          h2: ({ children }) => (
            <DocumentHeading hostLevel={hostHeadingLevel} depth={2} className="mt-5 text-paragraph font-semibold first:mt-0">
              {children}
            </DocumentHeading>
          ),
          h3: ({ children }) => (
            <DocumentHeading hostLevel={hostHeadingLevel} depth={3} className="mt-4 text-body font-semibold first:mt-0">
              {children}
            </DocumentHeading>
          ),
          /*
            `####` and deeper are mapped rather than left to fall through. An
            unmapped one renders as a bare `<h4>`, which since the shift is the
            same tag a `##` renders as - so the two would be indistinguishable
            in the document outline while looking nothing alike on the page. No
            fixture goes this deep, and the weights say so: below `###` a
            heading is medium rather than semibold, which is as much hierarchy
            as a card this size can carry before the levels stop reading apart.
          */
          h4: ({ children }) => (
            <DocumentHeading hostLevel={hostHeadingLevel} depth={4} className="mt-3 text-body font-medium first:mt-0">
              {children}
            </DocumentHeading>
          ),
          h5: ({ children }) => (
            <DocumentHeading hostLevel={hostHeadingLevel} depth={5} className="mt-3 text-body font-medium first:mt-0">
              {children}
            </DocumentHeading>
          ),
          h6: ({ children }) => (
            <DocumentHeading hostLevel={hostHeadingLevel} depth={6} className="mt-3 text-body font-medium first:mt-0">
              {children}
            </DocumentHeading>
          ),
          p: ({ children }) => <p className="my-1.5 first:mt-0 last:mb-0">{children}</p>,
          li: ({ children }) => <li className="my-0.5">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer noopener" className="text-inherit underline underline-offset-2">
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}

export type PromptViewMode = "rendered" | "source";

const MODES = [
  { value: "rendered", verb: "rendered", icon: Eye },
  { value: "source", verb: "source", icon: CodeXml },
] as const;

/**
 * The control's own box, in numbers, because the space the prose keeps clear
 * for it has to be reserved by a different element than the one that fills it -
 * see the spacer in `PromptView`.
 *
 * Derived from `MODES` rather than written down as one width, so the day a
 * third view arrives the reservation grows with the control instead of leaving
 * the new button sitting on top of a sentence.
 */
const CONTROL_BUTTON_PX = 24;
const CONTROL_GAP_PX = 2;
const CONTROL_WIDTH_PX = MODES.length * CONTROL_BUTTON_PX + (MODES.length - 1) * CONTROL_GAP_PX;

export type PromptViewProps = {
  /** The prompt, verbatim. Markdown by default, the same string in source. */
  prompt: string;
  /**
   * What this prompt is, in the host's words: "Prompt", "Step 2". It names the
   * view control for assistive tech, which matters most on a page that renders
   * several of these at once.
   */
  label?: string;
  /**
   * The level of the nearest heading above this view. The document's own
   * headings render one below it. See `DEFAULT_HOST_HEADING_LEVEL`.
   */
  hostHeadingLevel?: HostHeadingLevel;
  /** Controlled mode. Leave unset and the view keeps its own. */
  mode?: PromptViewMode;
  /**
   * Fires on every switch, controlled or not. A host that clips the body needs
   * this: the two views are different heights, and a clip is a measurement.
   */
  onModeChange?: (mode: PromptViewMode) => void;
  /** Outer card. */
  className?: string;
  /** The body element, for a host measuring its own overflow. */
  bodyRef?: RefObject<HTMLDivElement | null>;
  /** The body element's id, for a host pointing `aria-controls` at it. */
  bodyId?: string;
  /** The body element's classes. A clip belongs here. */
  bodyClassName?: string;
  /**
   * Softens a clipped bottom edge. A height clip lands mid-line wherever the
   * line happens to fall, and a heading sheared in half reads as a rendering
   * bug; the fade says "clipped" instead. It is a mask, like `useScrollFade`,
   * so it costs nothing to be wrong about the background behind it - which
   * matters the moment one of these is nested in a row that has its own.
   */
  fadeBottomEdge?: boolean;
};

/**
 * Solid until the last eighth, then out. A wider ramp than `useScrollFade`'s
 * 95%, and deliberately: that one softens an edge the reader can scroll past,
 * where this one is the end of what is shown until a button is pressed, and a
 * 5% ramp over a hard clip reads as a line that happens to be faint.
 */
const CLIP_FADE_MASK =
  "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,1) 88%, rgba(0,0,0,0) 100%)";

/** A prompt shown as a card: the prompt as a formatted document, with its source one click away. */
export function PromptView({
  prompt,
  label = "Prompt",
  hostHeadingLevel = DEFAULT_HOST_HEADING_LEVEL,
  mode: controlledMode,
  onModeChange,
  className,
  bodyRef,
  bodyId,
  bodyClassName,
  fadeBottomEdge = false,
}: PromptViewProps) {
  const [uncontrolledMode, setUncontrolledMode] = useState<PromptViewMode>("rendered");
  const mode = controlledMode ?? uncontrolledMode;

  return (
    <div
      className={cn(
        "relative rounded-[10px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-4 py-3 text-body text-[var(--text-secondary)]",
        className,
      )}
    >
      {/*
        A radiogroup rather than one button that swaps its own icon: both
        states are visible, so which one is active is a fact the control can
        state instead of a fact the reader has to infer from an icon they have
        not seen before. `aria-label` sits on the buttons, which carry
        role="radio" - a label on a roleless element is announced by nothing.

        It sits in the prompt's own top-right corner rather than taking a row
        above it. A row cost every one of these 28px of vertical space - one per
        workflow step - to hold two 24px icons, and the corner it sat in was
        empty anyway.

        Positioned against the card, NOT parked in the body with the text it
        sits beside. A host clips that body with `overflow:hidden` - the agent
        page clamps it to 176px - and everything a button paints outside its own
        box goes with it: the active chip's `shadow-elevation-1` and, worse, the
        focus ring, which is a 1px edge plus a 6px glow and so needs 7px of room
        on two sides that the clip does not have. Out here it paints into the
        card's own padding, which is empty and clips nothing.

        `right-4 top-3` is the card's padding, so the control lines up with the
        top-right corner of the prose rather than hanging into the gutter beside
        it. That is the edge the reader sees the text end at, and it is the one
        the reserved space below is measured from.
      */}
      <div
        role="radiogroup"
        aria-label={`${label} view`}
        className="absolute right-4 top-3 flex items-center gap-0.5"
      >
        {MODES.map(({ value, verb, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            aria-label={`${label} ${verb}`}
            onClick={() => {
              setUncontrolledMode(value);
              onModeChange?.(value);
            }}
            className={cn(
              "flex size-6 items-center justify-center rounded-[6px] transition-colors duration-fast ease-out focus:outline-none focus-visible:shadow-[var(--shadow-focus)]",
              mode === value
                ? "bg-[var(--bg-primary)] text-[var(--text-primary)] shadow-control-thumb"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            <Icon className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        ))}
      </div>

      <div
        ref={bodyRef}
        id={bodyId}
        /*
          `flow-root` so the body contains the spacer float. Without it a prompt
          too short to reach past it - or an empty one, which `PromptMarkdown`
          renders as nothing at all - leaves a body of no height at all, and the
          host's overflow measurement reads a box shorter than what is on
          screen.
        */
        className={cn("min-w-0 flow-root", bodyClassName)}
        style={fadeBottomEdge ? { maskImage: CLIP_FADE_MASK, WebkitMaskImage: CLIP_FADE_MASK } : undefined}
      >
        {/*
          The hole the control sits in. A float rather than an overlay with
          nothing under it: a float shortens the line boxes beside it, so the
          document's opening lines wrap around the control instead of running
          underneath it, and an absolutely positioned control would otherwise
          sit on top of whatever the first line happens to say - which on a
          prompt is the line a buyer reads first.

          It has to be this second element because the control itself cannot
          live in here: the clip that a host puts on this body would cut the
          focus ring off. So the empty box reserves the space and the control,
          out in the card, fills it.

          Sized from the control's own geometry plus `ml-3` for the gap the text
          keeps off it, and right-aligned to the same prose edge the control is.
          24px against a 21px line means the first two lines wrap and the third
          runs full width - one line's worth would leave the buttons' last 3px
          overhanging the text below them.
        */}
        <div
          aria-hidden
          className="float-right ml-3"
          style={{ width: CONTROL_WIDTH_PX, height: CONTROL_BUTTON_PX }}
        />

        {mode === "rendered" ? (
          <PromptMarkdown text={prompt} hostHeadingLevel={hostHeadingLevel} />
        ) : (
          /*
            Whitespace is part of a prompt's meaning, and the point of this view
            is to hand over the exact bytes, so the source wraps rather than
            scrolling sideways: a line a reader has to drag into view is a line
            they will copy wrong.

            The same `text-body` the rendered view sets. These are two views of
            one document, and a reader switching between them to check a phrase
            against the markup that produced it should be changing the
            rendering, not the size they are reading at.
          */
          <pre className="m-0 whitespace-pre-wrap break-words font-mono text-body leading-[1.5] tracking-mono">
            {prompt}
          </pre>
        )}
      </div>
    </div>
  );
}
