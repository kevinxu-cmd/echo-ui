/**
 * A right-click menu: the same panel chrome as a kebab menu, anchored to the
 * pointer instead of a trigger button.
 *
 * It is an accelerator, never the only route to an action - whatever it
 * offers must also be reachable from a visible control (a row's kebab, say).
 */
import { useState, type ReactNode } from "react";

import { Portal } from "~/components/ui/atoms/portal";
import { Menu, MenuContent, MenuTrigger } from "~/components/ui/molecules/menu";

/** Viewport point the menu opens from. */
export type ContextMenuPoint = { x: number; y: number };

/**
 * A right-click outside the open menu closes it on the press, before the browser's own menu
 * event arrives, so nothing on the page is left to cancel that event. This cancels the one
 * that press brings (on a card, the grid's handler still opens this menu there); the next
 * press clears it in case none comes.
 */
function swallowNextContextMenu() {
  const swallow = (event: MouseEvent) => event.preventDefault();
  const done = () => {
    document.removeEventListener("contextmenu", swallow, true);
    document.removeEventListener("pointerdown", done, true);
  };
  document.addEventListener("contextmenu", swallow, { capture: true, once: true });
  // Added after this press finishes dispatching, so only a later press clears it.
  setTimeout(() => document.addEventListener("pointerdown", done, { capture: true, once: true }));
}

/** Render only while a point is set; key it on the point so a new right-click remounts it there. */
export function ContextMenu({
  point,
  onClose,
  label,
  children,
}: {
  point: ContextMenuPoint;
  onClose: () => void;
  /** Names the menu: its zero-size trigger has no text to do it. */
  label: string;
  children: ReactNode;
}) {
  // The right-click focused the card under the pointer; closing hands focus back to it,
  // since the zero-size trigger below cannot take it.
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));

  // On <body>, so the fixed anchor measures from the viewport even inside a transformed
  // ancestor (the workflow palette), which would otherwise offset the menu by its own position.
  return (
    <Portal>
      <Menu
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <MenuTrigger asChild>
          <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: point.x, top: point.y }} />
        </MenuTrigger>
        <MenuContent
          align="start"
          sideOffset={0}
          aria-label={label}
          // The trigger has no text, so it cannot name the menu.
          aria-labelledby={undefined}
          // A second right-click on the open menu keeps it, never the browser's menu over it.
          onContextMenu={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => {
            const press = event.detail.originalEvent;
            if (press.button === 2 || (press.button === 0 && press.ctrlKey)) swallowNextContextMenu();
          }}
          onCloseAutoFocus={(event) => {
            if (!(opener instanceof HTMLElement) || !opener.isConnected) return;
            event.preventDefault();
            opener.focus();
          }}
        >
          {children}
        </MenuContent>
      </Menu>
    </Portal>
  );
}
