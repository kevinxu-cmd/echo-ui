/**
 * The last input the person used, for focus that script moves on their behalf.
 *
 * Chrome shows a focus ring on any programmatic focus that follows a key press,
 * so a menu or dialog opened with the mouse and dismissed with Escape would hand
 * its trigger back with a ring. Overlays read this when they open and restore
 * focus quietly if a pointer opened them; one opened from the keyboard keeps
 * the browser's ring.
 */
let lastInput: "pointer" | "keyboard" = "keyboard";
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", () => (lastInput = "pointer"), true);
  document.addEventListener("keydown", () => (lastInput = "keyboard"), true);
}

export function lastInputWasPointer(): boolean {
  return lastInput === "pointer";
}

/** Focus `element`, without a ring when `quiet` (the surface it belongs to was opened by a pointer). */
export function focusFor(element: HTMLElement, quiet: boolean): void {
  element.focus(quiet ? ({ focusVisible: false } as FocusOptions) : undefined);
}
