import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router";
import { ChevronDown } from "lucide-react";

import { MENU_ROW_CLASS } from "~/components/ui/molecules/menu";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import { cn } from "~/utils/cn";

type NavGroupItem = { to: string; label: string; end?: boolean };

type NavGroupProps = {
  /** The group's base path. The group counts as open on this path and on every path under it. */
  to: string;
  /** The group's icon, in a 20px box before the label. */
  icon: ReactNode;
  /** The group's name, which also labels the list of its pages. */
  label: string;
  /** The group's pages. Set `end` on a page that should be marked only on its exact path, such as an overview at `to`. */
  items: NavGroupItem[];
  /** Draws the group as an icon button with a flyout, for the collapsed sidebar. */
  collapsed?: boolean;
};

export function isNavGroupActive(pathname: string, to: string): boolean {
  return pathname === to || pathname.startsWith(`${to}/`);
}

const PARENT =
  "flex cursor-pointer appearance-none items-center rounded-md border-0 bg-transparent text-body text-[var(--text-primary)] no-underline transition-colors duration-base ease-out hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

const SUB =
  "flex h-8 w-full items-center rounded-md px-[8px] text-body text-[var(--text-secondary)] no-underline transition-colors duration-base ease-out hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] aria-[current=page]:bg-[var(--bg-tertiary)] aria-[current=page]:font-medium aria-[current=page]:text-[var(--text-primary)]";

// The list keeps only 4px of indent and the row takes the other 4px as padding,
// so the pill reaches nearer the rail and the text lines up with the parent's.
const SUB_RAIL = "pl-[12px]";

// The collapsed rail's flyout is a menu panel, so its rows are menu rows; the current page keeps its pill.
const SUB_FLYOUT = cn(
  MENU_ROW_CLASS,
  "text-[var(--text-primary)] no-underline hover:bg-[var(--bg-tertiary)] aria-[current=page]:bg-[var(--bg-tertiary)] aria-[current=page]:font-medium",
);

const FLYOUT_CLOSE_DELAY_MS = 150;

function SubItems({
  items,
  label,
  className,
  rail = false,
  flyout = false,
}: {
  items: NavGroupItem[];
  label: string;
  className?: string;
  rail?: boolean;
  flyout?: boolean;
}) {
  return (
    <ul
      aria-label={label}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.altKey) event.stopPropagation();
      }}
      className={cn("m-0 flex list-none flex-col p-0", !flyout && "gap-[2px]", className)}
    >
      {items.map((item) => (
        <li key={item.to}>
          <NavLink to={item.to} end={item.end} className={flyout ? SUB_FLYOUT : cn(SUB, rail && SUB_RAIL)}>
            {item.label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

/**
 * A sidebar entry that holds a group of pages, such as Audit Logs with its
 * Overview, Chat logs, and Run logs pages.
 *
 * In the full sidebar it is a row that expands to list the pages under it,
 * marking the open page with a rail. It starts open whenever the reader is on
 * one of its pages, and clicking the row opens or closes it. In the collapsed
 * sidebar it is an icon button: hovering or focusing it opens a flyout with
 * the pages, and the Down or Right arrow key moves focus into the flyout.
 *
 * Use `NavItem` for an entry that is a single page.
 */
export function NavGroup({ to, icon, label, items, collapsed = false }: NavGroupProps) {
  const { pathname } = useLocation();
  const active = isNavGroupActive(pathname, to);
  const [expanded, setExpanded] = useState(active);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => setOpen(false), FLYOUT_CLOSE_DELAY_MS);
  };
  const openNow = () => {
    cancelClose();
    setOpen(true);
  };

  useEffect(() => cancelClose, []);

  useEffect(() => setExpanded(active), [active]);

  if (collapsed) {
    const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowRight") return;
      event.preventDefault();
      openNow();
      requestAnimationFrame(() => contentRef.current?.querySelector<HTMLAnchorElement>("a")?.focus());
    };
    return (
      <Popover open={open} onOpenChange={setOpen} modal={false}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={label}
            onMouseEnter={openNow}
            onMouseLeave={scheduleClose}
            onFocus={openNow}
            onBlur={scheduleClose}
            onKeyDown={onTriggerKeyDown}
            className={cn(PARENT, "size-8 justify-center", active && "bg-[var(--bg-tertiary)]")}
          >
            <span className="flex size-[17px] shrink-0 items-center justify-center" aria-hidden>
              {icon}
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          ref={contentRef}
          side="right"
          align="start"
          sideOffset={8}
          aria-label={label}
          onOpenAutoFocus={(event) => event.preventDefault()}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          className="w-44 p-1"
        >
          <p className="m-0 truncate px-2.5 pb-[3px] pt-[5px] text-small text-[var(--text-muted)]">{label}</p>
          <SubItems items={items} label={label} flyout />
        </PopoverContent>
      </Popover>
    );
  }

  const parentContent = (
    <>
      {/* 17px, the size NavItem draws its icon at, so the two kinds of row share one label edge. */}
      <span className="flex size-[17px] shrink-0 items-center justify-center" aria-hidden>
        {icon}
      </span>
      <span className="flex-1 truncate text-left">{label}</span>
      <ChevronDown
        className={cn(
          "size-[15px] shrink-0 text-[var(--text-muted)] transition-transform duration-base ease-out",
          expanded && "rotate-180",
        )}
        aria-hidden
      />
    </>
  );
  // Same 8px icon gap as NavItem, so group labels line up with the plain rows.
  const parentClass = cn(PARENT, "h-8 w-full gap-[8px] px-[8px]", active && "font-medium");

  return (
    <div className="flex flex-col gap-[2px]">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((wasExpanded) => !wasExpanded)}
        className={parentClass}
      >
        {parentContent}
      </button>
      {expanded ? (
        <SubItems
          items={items}
          label={label}
          rail
          className="ml-[16px] border-l border-solid border-[var(--border-subtle)] pl-[4px]"
        />
      ) : null}
    </div>
  );
}
