/**
 * Caret-report de-duplication for the composer.
 *
 * The textarea reports its caret from four handlers - `change`, `keyUp`,
 * `click` and `select` - because the active `@` query is derived from the caret,
 * so arrowing or clicking out of a mention span has to close the popover the
 * same way typing a space does. The handlers overlap: one keystroke fires
 * `change`, then `select`, then `keyUp`, and each one used to push state into
 * the chat route.
 *
 * Measured in Brave through an injected DevTools hook counting React commits,
 * against an idle baseline of 0, before this guard and after it:
 *
 *   30-turn thread, per keystroke   2.32 -> 1.71
 *    5-turn thread, per keystroke   2.00 -> 1.55
 *    click in the textarea             2 -> 1
 *
 * The commits left over are the route's own, not duplicate reports.
 *
 * Only the FIRST handler in each burst carries new information. This keeps the
 * last reported pair and drops the repeats, so a burst costs one report.
 */

export type CaretReport = { value: string; caret: number };

/**
 * True when this report differs from the last one dispatched, i.e. when the
 * text or the caret actually moved. `null` means nothing has been reported yet.
 */
export function shouldReportCaret(last: CaretReport | null, next: CaretReport): boolean {
  return last === null || last.value !== next.value || last.caret !== next.caret;
}
