import { type ReactNode } from "react";
import { NavLink } from "react-router";

import { Tooltip } from "~/components/ui/molecules/tooltip";
import { cn } from "~/utils/cn";

const BASE =
  "flex items-center rounded-md bg-transparent text-body text-[var(--text-primary)] transition-colors duration-base ease-out hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] aria-[current=page]:bg-[var(--bg-tertiary)] aria-[current=page]:font-medium";

export type NavItemProps = {
  to: string;
  icon: ReactNode;
  label: string;
  collapsed?: boolean;
  end?: boolean;
  trailing?: ReactNode;
  state?: unknown;
  /** `data-tour` anchor for first-visit tours (`~/lib/tours`). */
  tour?: string;
};

/**
 * A row in the primary sidebar that links to a destination and highlights
 * itself while that page is open.
 *
 * `NavItem` renders a router link, so it needs a router in scope, and it works
 * out its own active state from the current URL: there is no `active` prop.
 * Set `end` on a route that would otherwise stay active while one of its child
 * routes is open.
 *
 * `collapsed` drops the label and leaves the icon, with the label in a tooltip,
 * which is why every nav item needs an icon that reads on its own.
 */
export function NavItem({ to, icon, label, collapsed = false, end = false, trailing, state, tour }: NavItemProps) {
  return (
    <Tooltip label={label} side="right" delayDuration={0} disabled={!collapsed}>
      <NavLink
        to={to}
        end={end}
        state={state}
        aria-label={label}
        data-tour={tour}
        className={cn(BASE, collapsed ? "size-8 justify-center" : "h-8 w-full gap-[8px] px-[8px]")}
      >
        <span className="flex size-[17px] shrink-0 items-center justify-center" aria-hidden>
          {icon}
        </span>
        {!collapsed && <span className="flex-1 truncate text-left">{label}</span>}
        {!collapsed && trailing ? <span className="shrink-0">{trailing}</span> : null}
      </NavLink>
    </Tooltip>
  );
}
