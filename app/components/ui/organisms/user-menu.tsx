import { Fragment, type ReactNode } from "react";

import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "~/components/ui/molecules/menu";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export type UserMenuItemData = {
  icon: ReactNode;
  label: string;
  shortcut?: string;
  onSelect: () => void;
  destructive?: boolean;
  /** Renders a `MenuSeparator` immediately before this item, to set it apart from the group above, as for Log out. */
  separatorBefore?: boolean;
};

export type UserMenuProps = {
  /** The person's name, on the trigger. */
  name: string;
  /** A line under the name, such as the plan. */
  plan?: string;
  /** Shown as a label at the top of the menu. */
  email?: string;
  /** The avatar image. Without it, the trigger shows a plain circle. */
  avatarUrl?: string;
  /**
   * Replaces the built-in avatar with your own element, such as an `Avatar`
   * that falls back to initials.
   */
  avatar?: ReactNode;
  /** The menu items, in order: each with an icon, a label, and an `onSelect`, and optionally a shortcut, `destructive`, and `separatorBefore`. */
  items: UserMenuItemData[];
  /** Renders nothing, for the collapsed sidebar. */
  collapsed?: boolean;
};

/**
 * The account menu at the foot of the sidebar: the person's avatar, name, and
 * plan, opening a menu of account actions.
 *
 * Items are data rather than children, so the menu can render its own
 * separators and keep the list consistent. Set `separatorBefore` on the item
 * that starts a new group, typically Log out, and mark it `destructive`.
 *
 * The menu opens upward, above the trigger, and flips below it when there is
 * no room above. When `collapsed` is set, the component renders nothing.
 */
export function UserMenu({ name, plan, email, avatarUrl, avatar, items, collapsed = false }: UserMenuProps) {
  if (collapsed) return null;

  return (
    <div className="shrink-0">
      <Menu>
        <MenuTrigger asChild>
          <button
            type="button"
            className="flex h-[44px] w-full items-center gap-[10px] rounded-md bg-[var(--bg-secondary)] p-[8px] text-left transition-colors duration-base ease-out hover:bg-[var(--bg-tertiary)] active:bg-[var(--border-default)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            {avatar ? (
              avatar
            ) : avatarUrl ? (
              <img src={avatarUrl} alt="" className="size-[32px] shrink-0 rounded-full object-cover" />
            ) : (
              <div className="size-[32px] shrink-0 rounded-full bg-[var(--text-muted)]" />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-body text-[var(--text-primary)]">{name}</p>
              {plan ? <p className="text-small font-medium text-[var(--text-secondary)]">{plan}</p> : null}
            </div>
          </button>
        </MenuTrigger>
        <MenuContent side="top" align="start" sideOffset={4} alignOffset={8} className="w-[244px]">
          {email ? (
            <Tooltip label={email}>
              <MenuLabel>{email}</MenuLabel>
            </Tooltip>
          ) : null}
          {items.map((item) => (
            <Fragment key={item.label}>
              {item.separatorBefore ? <MenuSeparator /> : null}
              <MenuItem
                icon={item.icon}
                shortcut={item.shortcut}
                destructive={item.destructive}
                onSelect={item.onSelect}
              >
                {item.label}
              </MenuItem>
            </Fragment>
          ))}
        </MenuContent>
      </Menu>
    </div>
  );
}
