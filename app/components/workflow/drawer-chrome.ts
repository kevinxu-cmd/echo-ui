/**
 * Shared surface treatment for the docked drawers - the workflow canvas's left
 * palette (`palette-sidebar.tsx`) and right editor panel (`editor-panel.tsx`),
 * and `DetailPanel`. They float above the page the same way, so they must read
 * identically; keeping the class here is what stops them drifting apart.
 *
 * WHY NOT `shadow-elevation-2`. `--shadow-drawer` (app.css) is that token
 * with the ambient ink dropped from `--elevation-2` to `--elevation-0`: the
 * drawers hug the canvas, and the full 10% ambient read as a smudge across it.
 *
 * THE HAIRLINE is not in that shadow. An outer ring paints 0.5px beyond the
 * box, and these drawers mount flush against clipping wrapper edges, so three
 * of its sides vanish. An inset ring survives the clip but paints BELOW the
 * drawer's own children, so every opaque band flush against an edge - a grey
 * header, a grey section, a footer - hides it for its whole length. So the ring
 * is a `::after` layer over the whole box, above the contents and
 * `pointer-events-none`: all four edges get the same 0.5px whatever is
 * underneath, following the drawer's radius through the corners. Needs a
 * positioned drawer, which all three are (`absolute`).
 */
export const WORKFLOW_DRAWER_ELEVATION_CLASS =
  "shadow-drawer after:pointer-events-none after:absolute after:inset-0 after:z-[100] after:rounded-[inherit] after:shadow-[inset_0_0_0_0.5px_var(--ring-ink)]";

export const DRAWER_BODY_BOX_CLASS =
  "relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden";
