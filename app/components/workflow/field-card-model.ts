export const FIELD_HEIGHT_MIN = 60;
export const FIELD_HEIGHT_MAX = 900;
const NUDGE_PX = 20;
/** Vertical padding inside the field body: 8px top, 16px bottom so the last line clears the grip. */
const BODY_PADDING_Y = 24;

export function clampFieldHeight(px: number): number {
  return Math.round(Math.min(FIELD_HEIGHT_MAX, Math.max(FIELD_HEIGHT_MIN, px)));
}

/** Height of a field body showing `rows` lines at `lineHeightPx` each. */
export function fieldRowsHeight(rows: number, lineHeightPx: number): number {
  return Math.round(rows * lineHeightPx + BODY_PADDING_Y);
}

/**
 * Height after an arrow key on the resize grip, or null when the key does not
 * resize. Shift moves four steps at once.
 */
export function nudgedFieldHeight(current: number, key: string, shift: boolean): number | null {
  const step = key === "ArrowDown" ? NUDGE_PX : key === "ArrowUp" ? -NUDGE_PX : 0;
  if (step === 0) return null;
  return clampFieldHeight(current + (shift ? step * 4 : step));
}
