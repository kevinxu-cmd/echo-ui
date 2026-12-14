import { MoreHorizontal, type LucideIcon } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";

/**
 * A card's hover-revealed actions. The open menu holds them visible: its focus
 * and the pointer have both left the card, so neither hover nor focus-within
 * would, and the menu would hang off a trigger that faded out.
 */
export const LIBRARY_CARD_ACTIONS_CLASS =
  "pointer-events-auto -my-1 -mr-1.5 flex shrink-0 items-center opacity-0 transition-opacity duration-fast ease-out group-focus-within/card:opacity-100 group-hover/card:opacity-100 has-[[data-state=open]]:opacity-100";

export type LibraryMenuItem = {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
};

/**
 * The "..." actions menu on a library card or row. Radix portals and stacks
 * it, so it also works from inside the "View all" modal, and every dialog an
 * item opens lands on top of that modal.
 */
export function LibraryRowMenu({ items, label }: { items: LibraryMenuItem[]; label: string }) {
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label={label}
          className="size-7 rounded-[8px] text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] data-[state=open]:bg-[var(--bg-elevated)] data-[state=open]:text-[var(--text-primary)]"
        >
          <MoreHorizontal className="size-4" strokeWidth={2} aria-hidden />
        </Button>
      </MenuTrigger>
      <MenuContent align="end">
        {items.map(({ icon: Icon, label: itemLabel, onClick, danger, disabled }) => (
          <MenuItem
            key={itemLabel}
            icon={<Icon aria-hidden />}
            destructive={danger}
            disabled={disabled}
            onSelect={onClick}
          >
            {itemLabel}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
