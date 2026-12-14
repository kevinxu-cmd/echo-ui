/** Sidebar recents: show 30 rows; fetch one extra to detect overflow. */
export const RECENT_SIDEBAR_FETCH = 31;

/**
 * True stroke width, in CSS px, for an icon labelled in 14px `text-body`: the
 * left rail's nav rows.
 *
 * It is the weight of the type it sits beside, not a round number. DM Sans at
 * the rail's regular weight (`--font-weight-regular`, 450) draws a 92/1000em
 * stem - measured off `dm-sans-variable.woff2`, not assumed - so at 14px the
 * label's stem is 1.288px. A stroke of 1.3 lands on that, so an icon and its
 * label read as one object; the 1.4 this replaced was the 500 stem (1.400px),
 * which made every inactive row's icon a step heavier than its own label.
 *
 * Pair it with Lucide's `absoluteStrokeWidth` so the number survives the
 * viewBox scale: without it a 24-unit glyph drawn at 18px renders its stroke at
 * 0.75x, and a 16px one at 0.67x, so the same prop would mean three different
 * weights down one rail.
 */
export const SIDEBAR_ICON_STROKE = 1.3;

/**
 * The same rule for an icon labelled in 12px `text-small`: the section headers
 * that head a sidebar's own content ("Recents", "Recently Updated", "Previous
 * Versions", "Recent Chat Logs") and the affordances parked in those header
 * rows.
 *
 * A stroke matched to type has to be re-derived per type size - it is not one
 * number for the whole sidebar. The 92/1000em stem at 12px is 1.104px, so 1.1,
 * a fifth of a pixel lighter than the nav rows above it, because its label is
 * two points smaller.
 *
 * These headers had inherited `strokeWidth={2}` with no `absoluteStrokeWidth`,
 * which a 16px box renders at 2 x 16/24 = 1.333px. That put the heaviest ink in
 * the sidebar next to its lightest type - 21% over its own label's stem, and
 * heavier than a nav row whose label is larger - which is why the section
 * clock read as a darker object than the words beside it.
 */
export const SIDEBAR_SECTION_ICON_STROKE = 1.1;
