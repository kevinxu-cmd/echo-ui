/**
 * How the harness tells a real failure from browser noise, and where it shows
 * one when someone opens the harness URL directly.
 */

/**
 * The browser reports "ResizeObserver loop completed with undelivered
 * notifications" (or, in older engines, "loop limit exceeded") as a window
 * `error` without an error object when a resize callback changes layout again.
 * It is a notice, not a failure: every observer still runs next frame. Any
 * event that carries a real error stays fatal.
 */
export function isBenignError(event: { error?: unknown; message?: string }): boolean {
  return event.error == null && /ResizeObserver loop/.test(event.message ?? "");
}

const PANEL_ID = "embed-error";

/**
 * A message beside `#root`, never inside it: React owns `#root`, and writing
 * into its DOM would leave React's tree out of step with the page, so a later
 * render (a theme switch) could not recover. In thumbnail mode the panel is
 * hidden with every other sibling of `#root` (embed.css).
 */
export function errorPanel(doc: Document) {
  return {
    show(message: string) {
      let panel = doc.getElementById(PANEL_ID);
      if (!panel) {
        panel = doc.createElement("div");
        panel.id = PANEL_ID;
        panel.setAttribute("role", "alert");
        doc.body.appendChild(panel);
      }
      panel.textContent = message;
    },
    clear() {
      doc.getElementById(PANEL_ID)?.remove();
    },
  };
}
