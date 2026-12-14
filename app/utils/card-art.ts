/**
 * Deterministic card art, shared by the marketplace listing cards and the
 * library cards for agents and workflows.
 *
 * Every card gets a gradient derived from its id, so a grid looks authored
 * without anyone authoring anything and a given thing's art never changes
 * between renders or sessions. It lives outside `components/marketplace`
 * because the agent and workflow libraries draw the same banner: a feature
 * module is the wrong place for something two other features import.
 *
 * Everything here is pure and free of React, which is what makes it testable.
 */

import { CATEGORY_TOKEN, type CardCategory } from "./card-category";

/**
 * What the art is keyed on, which is deliberately *not* the kind.
 *
 * Three of the five are the marketplace's kinds. The fourth exists because an
 * agent is the one kind a person meets in two genuinely different ways. A chat
 * agent is talked to and a tool agent is reached for, and that is a bigger
 * difference to somebody scanning a grid than the difference between a tool
 * agent and the workflow that calls it. The two used to share one warm family,
 * so the grid's loudest channel said nothing about the one distinction that
 * changes what you do next.
 *
 * The fifth is the dataroom, which is not a kind anyone lists but is a place
 * Home sends people to. It used to borrow the skill band, which told anyone who
 * knew the colours that adding a file made a skill.
 */
export type CardArtFamily = "workflow" | "agent-chat" | "agent-tool" | "skill" | "dataroom";

/**
 * Accent-token pairs per family, so the art inherits dark mode for free.
 *
 * Family picks the band, the id picks the variant inside it. That split is the
 * whole point: colour is the fastest channel a person has, faster than reading
 * a badge and faster than resolving a glyph, so spending it on family buys the
 * clearest separation available on a card.
 *
 * What separates the families is the LEADING accent, not the pair. Five
 * families cannot hold disjoint pairs out of an eight-accent palette - that
 * needs ten - and the leading stop is the one worth spending anyway: it is
 * the strong end of the ramp, which is most of the banner, and the colour the
 * identity tile paints its glyph with. Trailing stops are shared freely; no two
 * families ever lead with the same accent.
 *
 * The two agent bands are neighbours rather than opposites, and deliberately:
 * they are still both agents, and pushing one across the wheel would have made
 * a tool agent look less like a chat agent than like a workflow, which is the
 * wrong grouping. Magenta against amber separates them while keeping both
 * unmistakably warm.
 *
 * Both agent families also spend all their variance on the trailing stop, where
 * workflow and skill vary the lead as well. That is the point: a chat agent is
 * pink and a tool agent is orange, every time, with no variant of one that
 * edges toward the other. It is the distinction that changes what a person does
 * next, so it is the one the colour is not allowed to blur.
 *
 * Ordering is part of the contract: `gradientIndexFor` maps a hash onto a
 * family's list, so reordering one repaints every item in it.
 */
export const FAMILY_GRADIENTS: Record<
  CardArtFamily,
  readonly (readonly [string, string])[]
> = {
  // Cool. A workflow is infrastructure, and blue is where the product already
  // puts system-level things.
  workflow: [
    ["--accent-blue", "--accent-purple"],
    ["--accent-purple", "--accent-blue"],
  ],
  // Always pink, into violet or into vermilion. The one you talk to, and the
  // one a person is most likely to think of as having a personality - pink is
  // the warmest thing in the palette that still reads as a face rather than as
  // a warning.
  "agent-chat": [
    ["--accent-pink", "--accent-purple"],
    ["--accent-pink", "--accent-red"],
  ],
  // Always orange. Equipment: hot, mechanical, and the end of the warm band
  // furthest from the chat agent's violet cast. Orange is also what the product
  // already spends on running and in-flight things, which is what a tool agent
  // is doing whenever anybody sees it work.
  "agent-tool": [
    ["--accent-orange", "--accent-red"],
    ["--accent-orange", "--accent-yellow"],
  ],
  // Green-yellow. Reads as small, quick and safe, which is exactly what a
  // capability with no judgement of its own is.
  skill: [
    ["--accent-green", "--accent-yellow"],
    ["--accent-yellow", "--accent-green"],
  ],
  dataroom: [
    ["--accent-teal", "--accent-blue"],
    ["--accent-teal", "--accent-green"],
  ],
};

/** Every family, for exhaustive iteration in tests and pickers. */
export const CARD_ART_FAMILIES = Object.keys(FAMILY_GRADIENTS) as CardArtFamily[];

/** Angles cycle independently of the colour pair so neighbours rarely rhyme. */
const ANGLES = [135, 160, 115, 200] as const;

/**
 * FNV-1a. Chosen for being short, stable across platforms, and well spread over
 * short ASCII strings, which is all an id is.
 */
export function hashId(id: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function gradientIndexFor(id: string, family: CardArtFamily): number {
  return hashId(id) % FAMILY_GRADIENTS[family].length;
}

/**
 * The gradient ramp runs accent-to-accent, and takes the polar path.
 *
 * sRGB is the CSS default and it is wrong for this: interpolating two saturated
 * accents in sRGB dips through a desaturated, darker midpoint, so the
 * orange-to-purple pair reads brown across the middle of the banner.
 *
 * Oklch over oklab was decided by rendering all eight pairs both ways rather
 * than on theory. Oklab removes the muddiness but its rectangular path still
 * leaves a greyish midpoint on the widest-hue pairs; oklch takes the polar hue
 * arc and holds chroma the whole way, so orange-to-purple passes through pink
 * and blue-to-green through cyan. The hue sweep is the point here, not a
 * hazard: every pair in the palette is close enough on the wheel that the arc
 * stays inside colours that belong with both stops.
 */
const RAMP_SPACE = "oklch";

/**
 * The softening mix runs accent-to-SURFACE, and must not take the polar path.
 *
 * Same reasoning inverted, and it matters far more. A hue arc is a feature
 * between two accents and a defect against the page: an arc needs two hues to
 * run between, and the surface has no hue worth honouring.
 *
 * CSS says an achromatic colour's hue is *powerless* and yields to the other
 * stop, which is why light mode was always fine - `--card-art-ground` resolves
 * to #ffffff there, chroma exactly zero. The dark ground is not neutral: it
 * carries a chroma of 0.0038 at hue 229, deliberately inherited from
 * `--bg-primary` when it was lifted. Tiny, but non-zero is all the rule asks, so
 * its blue hue counted for its full share of the mix and dragged every accent
 * round the wheel in proportion to how much surface was in it. At the library
 * banner's 26% the orange family landed on hue 183 - a cyan banner for the
 * tool agent, whose whole identity is that it is orange - and pink landed on
 * violet at 265. The stronger the tint, the less it showed, which is why it
 * survived: it was mild at the old 74% art preset and worst exactly where the
 * design had already gone lightest.
 *
 * Oklab is rectangular, so a mix toward a near-neutral just desaturates and
 * darkens along a straight line. No arc, no drag, and the hue that arrives is
 * the hue that set out.
 */
const SOFTEN_SPACE = "oklab";

/**
 * The category glow's geometry, per surface.
 *
 * A bloom around the identity icon, not a band. The straight band this
 * replaces read as a rule drawn over the art - tape across the gradient - and
 * on the library banner it ran under the name as a stripe. Centred on the icon
 * instead, the colour reads as light the icon is casting: the card's own mark
 * tells you the department, and the gradient it sits on still tells you the
 * kind.
 *
 * The anchor is the banner's bottom-left corner on both surfaces, which is
 * where each card already puts its identity icon: the marketplace tile sits in
 * that corner and the library badge starts it. So the department reads as
 * light coming off the card's own mark without the geometry having to track
 * the mark's box.
 *
 * The radius is large on purpose. A corner anchor means the peak lands on the
 * banner's bottom edge and is clipped by it, and a tight bloom cut through its
 * core is a bar again - the exact thing this replaced. At this size the alpha
 * changes slowly enough across the corner that the clipped edge reads as a
 * wash falling out of frame rather than as a cut.
 *
 * `ry` runs past 100% for the same reason: the banner is a wide strip, so a
 * radius that fills it horizontally has to exceed its height to stay anywhere
 * near round.
 */
const GLOW_SHAPE = {
  /** The marketplace banner, 104px tall (132px on the featured strip). */
  art: { at: "0% 100%", rx: 90, ry: 135 },
  /** The library banner, ~48px tall, with the name across it. */
  banner: { at: "0% 100%", rx: 90, ry: 135 },
} as const;

/**
 * How much accent survives the mix toward the page surface, per stop.
 *
 * Two presets, close together on purpose. `art` used to run at 74/52 against
 * the banner's 26/14, and the two surfaces read as different products: the same
 * agent was a saturated poster in the marketplace and a pale tint in the
 * library. They now sit a few points apart, and what separates them is the
 * banner's height and its watermark rather than its saturation. The lighter
 * end won because the marketplace card is the one that had drifted - a catalog
 * of 24 loud gradients is a swatch book, and the colour stops carrying meaning
 * once every card is shouting.
 *
 * `banner` stays the fainter of the two because it carries the name, the
 * connector marks and the row menu ON it, so it has to be a tint rather than a
 * picture. Those numbers are chosen against the text rather than against the
 * palette: the stops are mixed most of the way to `--card-art-ground`, which
 * sits within a hair of the surface `--text-primary` is contrast-checked on, so
 * the name stays as readable as it is anywhere else in the card. Raising them
 * is how you get a card that looks better in a screenshot and fails a contrast
 * check. Lifting the dark ground costs some of that headroom and was measured
 * for it: the worst name-on-banner contrast in dark goes 11.40:1 to 7.86:1,
 * still well clear of the 4.5:1 floor.
 *
 * `glow` is the peak alpha the category glow is drawn at, and it splits for
 * the same reason: the marketplace banner has nothing on it, the library
 * banner has the name running out of the glow.
 *
 * What lightening costs, stated plainly, because it is the one real objection
 * to it. Family separation is proportional to tint: the closest pair, chat
 * agent against tool agent, measured 0.123 apart in OKLab at the old 74% and
 * measures 0.057 now. That is half the distance, and still twice the ~0.02 a
 * flat area needs to read as a different colour - and wider than the 0.043 the
 * library banner has been shipping at all along, which is the surface this one
 * was asked to match. Going lighter again is what would break it.
 *
 * The glow is louder per pixel than the family gap is, which sounds backwards
 * until you count area: the bloom fades out inside its own corner and the
 * family owns the rest of the banner, and kind is additionally carried by the
 * identity tile, the marketplace card's watermark and a badge that spells it
 * out. Category is said once, in one place, so it is the one that has to be
 * said clearly.
 */
const INTENSITY = {
  art: { from: 34, to: 20, highlight: true, glow: 46, glowShape: GLOW_SHAPE.art },
  banner: { from: 26, to: 14, highlight: false, glow: 36, glowShape: GLOW_SHAPE.banner },
} as const;

export type CardArtIntensity = keyof typeof INTENSITY;

/**
 * Raw accents are far too saturated to sit behind a card. Each stop is mixed
 * back toward a near-neutral ground, which both mutes it and keeps the art
 * anchored to whichever theme is active.
 *
 * The ground is `--card-art-ground` rather than `--bg-primary`, and the two are
 * the same colour in light mode and deliberately not in dark.
 *
 * Both themes spend the same accent percentages, so the ground is the whole of
 * the difference between them - and in dark mode two thirds of every stop was
 * `--bg-primary`, which is near-black. Measured: the leading stop averaged
 * OKLab L 0.874 in light and 0.336 in dark, at identical chroma. The dark
 * banner was not washed out, it was simply dim, which is why the fix is the
 * ground and not the percentages: raising those would have made the art louder
 * rather than lighter, and family separation is already the thing the
 * intensities are spending their budget on.
 *
 * `--card-art-ground` lifts that near-black to L 0.30 in dark, at the same hue
 * and chroma as `--bg-primary` so it still reads as the same family of surface.
 * The leading stop lands at 0.417, which is a visible step up and still
 * nowhere near light mode's 0.874 - dark art stays unmistakably dark.
 */
function softened(token: string, accentPercent: number): string {
  return `color-mix(in ${SOFTEN_SPACE}, var(${token}) ${accentPercent}%, var(--card-art-ground))`;
}

/**
 * The glow's falloff, shared by both surfaces.
 *
 * Roughly a Gaussian rather than a filled disc: alpha drops off along the
 * ellipse's radius so the bloom has no edge of its own to read as a shape.
 * Everything past `fade` stays pure family gradient, so "what kind of thing is
 * this" is answered exactly as fast as it was before.
 *
 * Interpolated in oklab rather than the oklch the base ramp uses. This
 * gradient runs colour-to-transparent, and transparent has no hue for a polar
 * space to take an arc through; oklab's rectangular path with premultiplied
 * alpha is what keeps the fade clean instead of swinging round the wheel on
 * the way out.
 */
const GLOW = {
  /** Inner stops: fraction of the peak alpha, and position along the radius. */
  stops: [
    [1, 0],
    [0.52, 30],
    [0.14, 58],
  ],
  /** Where the glow has fully faded, as % of the radius. */
  fade: 78,
} as const;

/**
 * A category token, re-sat at the theme's tuned lightness and chroma.
 *
 * The raw `--category-*` scale holds one lightness per theme but each hue's
 * MAXIMUM sRGB chroma, so the loud hues landed heavier on a banner than the
 * quiet ones. Rebuilding each token in OKLCH at one fixed L and C - keeping
 * only its hue - puts every category at the same perceptual weight over any
 * family gradient. The two numbers live in app.css beside the tokens they
 * tune, one pair per theme, which is also what keeps this dark-mode aware.
 */
function tuned(token: string): string {
  return resat(token, "tuned");
}

/**
 * The same hue as ink, for the word that names the category.
 *
 * The tuned pair is built for a bloom drawn at half alpha and fails contrast
 * the moment it is asked to be text on the light theme. A second pair, held
 * beside the first in app.css, sits the hue where an 11px label clears 4.5:1
 * on every family gradient the label can land on. Hue is still the only thing
 * the token keeps, which is what makes the word and its light agree.
 *
 * Exported on its own because the word is not always on the art: the detail
 * page names the department in its byline, on the page surface, and that link
 * has to be the same colour as the card's eyebrow without needing an id to
 * hash or a family to pick.
 */
export function categoryInk(category: CardCategory): string {
  return resat(CATEGORY_TOKEN[category], "ink");
}

/** One category token rebuilt at a named lightness-and-chroma pair, hue kept. */
function resat(token: string, pair: "tuned" | "ink"): string {
  return `oklch(from var(${token}) var(--category-${pair}-l) var(--category-${pair}-c) h)`;
}

const HIGHLIGHT_IMAGE =
  "radial-gradient(120% 90% at 22% 8%, rgb(255 255 255 / 0.14), transparent 62%)";

export type CardArt = {
  /** Ready for `style={{ backgroundImage }}`. */
  backgroundImage: string;
  /**
   * Soft highlight laid over the gradient to give it depth, or `undefined` at
   * the tint intensity, where a white wash would only flatten the colour the
   * text is meant to sit on.
   */
  overlayImage?: string;
  /**
   * The gradient's leading accent, unsoftened, as a `var()` reference.
   *
   * The identity tile paints its glyph with this. Taking it from the art rather
   * than storing a colour per item keeps the tile tied to the band it sits on,
   * and because the band is chosen by family the tile ends up reinforcing the
   * family too, without ever showing its name.
   */
  accent: string;
  /**
   * The category glow, laid over the gradient, or `undefined` when the thing
   * has no category.
   *
   * Undefined rather than a transparent no-op so the absence is legible at the
   * call site and a card with no department draws one less layer. Nothing
   * downstream has to know what a category is - it paints this if it is there.
   */
  streakImage?: string;
  /**
   * The category as a text colour, or undefined for no category. The label
   * that names the department is set in this, so the word sits in the glow's
   * own hue; see `ink`.
   */
  categoryInk?: string;
};

/**
 * The category glow in the banner's leading corner, or undefined for no
 * category.
 *
 * Alpha falls off along the ellipse's radius through three stops - roughly a
 * Gaussian, not a filled disc - so the colour is strongest where the identity
 * icon sits and gone well before the banner's far side, which never carries
 * category colour at all.
 */
function glow(
  category: CardCategory,
  shape: (typeof GLOW_SHAPE)[keyof typeof GLOW_SHAPE],
  peakAlpha: number,
): string {
  const colour = tuned(CATEGORY_TOKEN[category]);
  const stops = GLOW.stops
    .map(([fraction, position]) => {
      const alpha = Math.round(peakAlpha * fraction * 10) / 10;
      return `color-mix(in oklab, ${colour} ${alpha}%, transparent) ${position}%`;
    })
    .join(", ");
  return `radial-gradient(${shape.rx}% ${shape.ry}% at ${shape.at} in oklab, ${stops}, transparent ${GLOW.fade}%)`;
}

/**
 * `category` is optional and nullable, because most callers legitimately do not
 * have one: a workflow carries no tags to derive it from, and a skill belongs
 * to no department by design. Passing null is the normal case, not a fallback.
 */
export function cardArt(
  id: string,
  family: CardArtFamily,
  intensity: CardArtIntensity = "art",
  category?: CardCategory | null,
): CardArt {
  const [from, to] = FAMILY_GRADIENTS[family][gradientIndexFor(id, family)];
  const angle = ANGLES[hashId(id) % ANGLES.length];
  const { from: fromPercent, to: toPercent, highlight, glow: glowAlpha, glowShape } = INTENSITY[intensity];
  return {
    backgroundImage: `linear-gradient(in ${RAMP_SPACE} ${angle}deg, ${softened(from, fromPercent)}, ${softened(to, toPercent)})`,
    overlayImage: highlight ? HIGHLIGHT_IMAGE : undefined,
    accent: `var(${from})`,
    streakImage: category ? glow(category, glowShape, glowAlpha) : undefined,
    categoryInk: category ? categoryInk(category) : undefined,
  };
}
