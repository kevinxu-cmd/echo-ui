/**
 * A story that moves focus on mount, such as a sheet or a dialog, would pull
 * the reader's keyboard focus out of the docs page and into its frame, where
 * a focus trap can keep it. These keep each kind of frame from doing that.
 */

/** A card is a picture: nothing in it can take focus, ever. */
export function makeInert(doc: Document) {
  doc.documentElement.inert = true;
}

/**
 * A component page's preview stays interactive, so programmatic focus waits
 * until the reader presses or types inside the frame. After that, stories
 * behave as they do in Storybook. Returns the release, for tests.
 */
export function holdFocusUntilInteraction(win: Window & typeof globalThis): () => void {
  const proto = win.HTMLElement.prototype;
  const focus = proto.focus;
  proto.focus = function heldFocus() {};
  const release = () => {
    proto.focus = focus;
    win.removeEventListener("pointerdown", release, true);
    win.removeEventListener("keydown", release, true);
  };
  win.addEventListener("pointerdown", release, true);
  win.addEventListener("keydown", release, true);
  return release;
}
