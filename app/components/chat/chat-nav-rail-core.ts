import type { Message } from "~/types/message";

/**
 * Pure logic for the vertical chat nav (message tick rail); DOM-free so the
 * math stays unit-testable.
 */

/** One conversation turn: a user prompt plus the reply that follows it. */
export type ChatNavTurn = {
  /** Id of the turn's user message; doubles as the transcript anchor id. */
  id: string;
  prompt: string;
  replyPreview: string;
};

/* Geometry (px). Rest pitch = thickness + gap. On hover the tick nearest the
   cursor grows in thickness with a wide bloom and in length with a tighter
   bloom, both tapering across their neighbours; the active tick rests longer
   than the field and still reaches full length under the cursor. The ticks
   keep their uniform rest pitch, so the field never shifts toward or away
   from the cursor. */
export const TICK_LENGTH_REST = 10;
export const TICK_LENGTH_ACTIVE = 14;
export const TICK_LENGTH_FULL = 28;
export const TICK_THICKNESS_REST = 2;
export const TICK_THICKNESS_NEIGHBOR = 4;
export const TICK_THICKNESS_FULL = 6;
export const GAP_REST = 8;
export const PITCH_REST = TICK_THICKNESS_REST + GAP_REST;
export const RAIL_INSET = 12;
// Wide bell for the thickness bloom: derived from the pitch so the heights taper
// across a few ticks and stay proportional when the rest gap changes. Raise or
// lower the multiplier to make the falloff more or less gradual.
export const PROXIMITY_RADIUS = 2.5 * PITCH_REST;
// Tighter bell for the length bloom - a fraction of the thickness radius, so the
// hovered tick reaches full width and its neighbours taper back to rest over
// fewer ticks than the fatness does. It tracks PROXIMITY_RADIUS as you tune it;
// lower the fraction to tighten the width taper, raise it (toward 1) to loosen.
export const LENGTH_RADIUS = PROXIMITY_RADIUS * 0.75;
export const CARD_ACTIVATION_DISTANCE = 24;
export const MIN_TURNS = 2;
// The rail shares the gutter with the transcript's scrollbar zone: ticks start
// at RAIL_GAP and a hover-grown tick reaches RAIL_GAP + TICK_LENGTH_FULL, so
// the gutter must at least cover that or the stage clips the bloom.
export const MIN_GUTTER = 52;

/* Transcript scrollbar zone. The transcript's scrollbar lives in the centering
   gutter between the text column and the tick rail, not inside the column: the
   scroll container extends SCROLLBAR_ZONE px past the wrapper and pads back
   everything the scrollbar does not consume, so the text keeps its full width
   (aligned with the composer) whether the browser reserves scrollbar space
   (classic) or paints it on top (overlay). */
export const SCROLLBAR_ZONE = 16;

export type ScrollbarInset = { marginRight: number; paddingRight: number };

/**
 * Right-edge inset pair for the transcript scroll container. `gutter` caps the
 * extension so a narrow stage never pushes the scrollbar into clipped space;
 * `scrollbarWidth` is measured (offsetWidth - clientWidth), 0 for overlay
 * scrollbars.
 */
export function transcriptScrollbarInset(gutter: number, scrollbarWidth: number): ScrollbarInset {
  const extension = Math.max(Math.min(SCROLLBAR_ZONE, gutter), 0);
  return {
    marginRight: extension > 0 ? -extension : 0,
    paddingRight: Math.max(extension - scrollbarWidth, 0),
  };
}

/* Preview card placement. The rail sits in the centering gutter right of the
   transcript, past the scrollbar zone (nav is `ml-[24px] w-[32px]`; the card
   keeps a 4px gap to the rail), and the stage clips overflow, so a right-side
   card may only use what the gutter leaves past the rail minus an edge inset. */
export const RAIL_GAP = SCROLLBAR_ZONE + 8;
export const RAIL_WIDTH = 32;
export const CARD_GAP = 0;
export const CARD_EDGE_INSET = 0;
export const CARD_MAX_WIDTH = 320;
export const CARD_MIN_WIDTH = 160;

export type CardPlacement = { side: "left" | "right"; maxWidth: number };

/**
 * Card goes right of the rail whenever the gutter can host a readable card
 * without being clipped by the stage, shrinking from CARD_MAX_WIDTH down to
 * CARD_MIN_WIDTH as the gutter narrows. Below that it returns to the left,
 * over the transcript, where the full width always fits (the wrapper is
 * wider than the card whenever the rail is visible).
 */
export function cardPlacement(gutter: number): CardPlacement {
  const available = gutter - RAIL_GAP - RAIL_WIDTH - CARD_GAP - CARD_EDGE_INSET;
  if (available >= CARD_MIN_WIDTH) {
    return { side: "right", maxWidth: Math.min(CARD_MAX_WIDTH, available) };
  }
  return { side: "left", maxWidth: CARD_MAX_WIDTH };
}

/**
 * Card top (nav-local px) for a card centered on `centerY`. The card is not
 * bound by the rail's own box: the nav sits vertically centered in the
 * wrapper, so half the leftover height lies beyond each rail end and the card
 * may overflow into it, clamping only at the wrapper's inset edges - where
 * the stage would actually clip. `available` is the wrapper height minus the
 * rail insets; on a compressed rail the overhang is zero and the clamp
 * reduces to the rail box itself.
 */
export function cardTop(
  centerY: number,
  cardHeight: number,
  railHeight: number,
  available: number,
): number {
  const half = cardHeight / 2;
  const overhang = Math.max((available - railHeight) / 2, 0);
  const min = -overhang + half;
  const max = Math.max(railHeight + overhang - half, min);
  return Math.min(Math.max(centerY, min), max) - half;
}

export function deriveTurns(messages: Message[]): ChatNavTurn[] {
  const turns: ChatNavTurn[] = [];
  for (const message of messages) {
    if (message.role === "user") {
      turns.push({ id: message.id, prompt: message.content, replyPreview: "" });
    } else {
      const current = turns[turns.length - 1];
      if (current && !current.replyPreview) current.replyPreview = message.content;
    }
  }
  return turns;
}

export type RailGeometry = { pitch: number; compressed: boolean };

/** Rest pitch until the rail runs out of height, then evenly compressed. */
export function railGeometry(turnCount: number, availableHeight: number): RailGeometry {
  if (turnCount <= 0) return { pitch: PITCH_REST, compressed: false };
  const pitch = Math.min(PITCH_REST, availableHeight / turnCount);
  return { pitch, compressed: pitch < PITCH_REST };
}

/**
 * Eased proximity: cosine bell over the radius, 1 under the cursor, 0 at the
 * edge. This is the hover kernel; each tick's influence is the bell sampled at
 * its distance from the pointer, so ticks grow and shrink continuously as the
 * cursor travels rather than snapping to whichever tick is nearest.
 */
export function proximityInfluence(distance: number, radius: number = PROXIMITY_RADIUS): number {
  const d = Math.min(Math.abs(distance) / radius, 1);
  return (Math.cos(d * Math.PI) + 1) / 2;
}

/** Tick thickness (px) for an influence: 2px at rest -> 6px under the cursor. */
export function tickThickness(influence: number): number {
  return TICK_THICKNESS_REST + (TICK_THICKNESS_FULL - TICK_THICKNESS_REST) * influence;
}

/**
 * Tick length (px). Rest is TICK_LENGTH_REST (TICK_LENGTH_ACTIVE for the
 * active tick, mirroring the static CSS rule); a fully emphasised (hovered)
 * tick reaches TICK_LENGTH_FULL. `emphasis` (0..1) is the eased length bell,
 * so the hovered tick lengthens fully and neighbours taper.
 */
export function tickLength(emphasis: number, isActive: boolean): number {
  const base = isActive ? TICK_LENGTH_ACTIVE : TICK_LENGTH_REST;
  return base + (TICK_LENGTH_FULL - base) * emphasis;
}

/* Click-to-jump scroll glide. Native smooth scrolling cannot be tuned and
   Chrome stretches long jumps well past 500ms, so tick clicks drive scrollTop
   by hand: the duration grows a little with distance but stays capped, and the
   strong ease-out front-loads the travel so the glide reads as an immediate
   fling with a soft landing. */
export const SCROLL_JUMP_MIN_MS = 160;
export const SCROLL_JUMP_MAX_MS = 280;
/** Travel (px) at which the glide duration reaches its cap. */
export const SCROLL_JUMP_SPAN_PX = 1200;

/** Glide duration (ms) for a jump of `distance` px; 0 means jump instantly. */
export function scrollJumpDuration(distance: number): number {
  const d = Math.abs(distance);
  if (d < 1) return 0;
  const t = Math.min(d / SCROLL_JUMP_SPAN_PX, 1);
  return SCROLL_JUMP_MIN_MS + (SCROLL_JUMP_MAX_MS - SCROLL_JUMP_MIN_MS) * t;
}

/** Strong ease-out (quintic): most of the travel lands in the first half. */
export function scrollJumpEase(t: number): number {
  const clamped = Math.min(Math.max(t, 0), 1);
  return 1 - (1 - clamped) ** 5;
}

/** Scroll-spy: last turn whose anchor sits above the top third of the viewport. */
export function findActiveIndex(
  anchorTops: number[],
  scrollTop: number,
  viewportHeight: number,
): number {
  if (anchorTops.length === 0) return -1;
  const threshold = scrollTop + viewportHeight / 3;
  let active = 0;
  for (let i = 0; i < anchorTops.length; i++) {
    if (anchorTops[i] <= threshold) active = i;
    else break;
  }
  return active;
}

export function truncateText(text: string, max: number): string {
  const collapsed = text.trim().replace(/\s+/g, " ");
  if (collapsed.length <= max) return collapsed;
  return `${collapsed.slice(0, Math.max(max - 1, 0)).trimEnd()}…`;
}
