import type { ComponentPropsWithRef, ReactElement, ReactNode } from "react";
import { cloneElement, isValidElement, useRef } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Check, ChevronRight } from "lucide-react";

import { ScrollFade } from "~/components/scroll-fade";
import { useOverlayContainer } from "~/components/ui/atoms/portal";
import { focusFor, lastInputWasPointer } from "~/lib/input-modality";
import { SwitchTrack } from "~/components/ui/atoms/switch";
import { cn } from "~/utils/cn";

/**
 * A dropdown of actions, opened from a trigger.
 *
 * Menus hold actions, not state. If the items are choices whose current value
 * matters, use `Select`, or a `MenuRadioGroup` inside a menu that also holds
 * actions.
 *
 * Build a menu from its parts. `Menu` holds the open state (pass `open` and
 * `onOpenChange` to control it), `MenuTrigger` wraps the control that opens it
 * (usually a `Button`, with `asChild`), and `MenuContent` is the panel. Inside
 * the panel, `MenuItem` runs an action, `MenuLabel` names a group, and
 * `MenuSeparator` divides groups.
 * `MenuRadioItem`, `MenuCheckboxItem`, and `MenuSwitchItem` hold choices and
 * settings, `MenuSub`, `MenuSubTrigger`, and `MenuSubContent` nest a section
 * behind a row, and `MenuScroll` caps a long section's height.
 */
export const Menu = DropdownMenu.Root;
export const MenuTrigger = DropdownMenu.Trigger;
export const MenuSub = DropdownMenu.Sub;
export const MenuRadioGroup = DropdownMenu.RadioGroup;

/** Height of one default menu row: 13px `text-menu` at 140% inside 6px above and below. */
export const MENU_ROW_HEIGHT_PX = 30;

/** Rows a `MenuScroll` section shows before it starts scrolling. */
export const MENU_SECTION_MAX_ROWS = 10;

/** One row's box, shared by every selectable menu row so they cannot drift. */
/** A disabled row dims and drops its pointer here rather than per caller: a row
 *  that looks clickable and silently does nothing is the worst of both. */
export const MENU_ROW_CLASS =
  "flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-2.5 py-[6px] text-menu outline-none transition-colors duration-fast ease-out data-[highlighted]:bg-[var(--bg-tertiary)] focus-visible:shadow-[var(--shadow-focus)] data-[disabled]:cursor-default data-[disabled]:opacity-50";

/**
 * A destructive row that follows an ordinary one draws its own divider above
 * it, the same 1px inset line and 5px air as MenuSeparator, so Delete is set
 * apart in every menu without each caller remembering a separator. A caller's
 * own MenuSeparator sits between the two rows and this rule then never fires.
 */
const DESTRUCTIVE_ROW_CLASS =
  "relative text-[var(--accent-red)] [[role=menuitem]:not([data-destructive])+&]:mt-[11px] " +
  "[[role=menuitem]:not([data-destructive])+&]:before:absolute [[role=menuitem]:not([data-destructive])+&]:before:inset-x-2.5 " +
  "[[role=menuitem]:not([data-destructive])+&]:before:-top-[6px] [[role=menuitem]:not([data-destructive])+&]:before:h-[var(--stroke-border)] " +
  "[[role=menuitem]:not([data-destructive])+&]:before:bg-[var(--border-subtle)] [[role=menuitem]:not([data-destructive])+&]:before:content-['']";

/**
 * A panel is capped at the space the viewport actually has (Radix measures it
 * into `--radix-dropdown-menu-content-available-height`), so a long menu
 * scrolls rather than running off the top and bottom of the screen. Inner
 * `MenuScroll` sections normally absorb the length first; this is the backstop
 * for a panel that is long for some other reason.
 */
const PANEL_CLASS =
  "z-overlay max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-[160px] overflow-y-auto overscroll-contain " +
  "rounded-lg bg-[var(--bg-primary)] p-1 shadow-elevation-2";

/** The panel's look without Radix's measured height, for a popup list that is not a Radix menu (a Select, a combobox). */
export const MENU_SURFACE_CLASS =
  "rounded-lg bg-[var(--bg-primary)] p-1 shadow-elevation-2";

/**
 * A row's leading icon, drawn to match the 13px copy beside it: the box is
 * 13px (lucide's 18-20 unit ink lands at 9.8-10.8px, against DM Sans' 9.1px
 * cap height) and the stroke is 1.2px on screen whatever the box, the stem of
 * DM Sans 450 at 13px. `--icon-optical` (app.css) enlarges the few lucide
 * glyphs whose ink is drawn smaller than the rest, so every row's icon reads
 * as one size. The 16px slot keeps labels aligned when a glyph is enlarged.
 */
export const MENU_ICON_CLASS =
  "flex size-4 shrink-0 items-center justify-center text-[var(--text-secondary)] " +
  "[&>svg]:size-[calc(13px*var(--icon-optical,1))] [&>svg.lucide]:[stroke-width:1.2px] [&>svg.lucide_*]:[vector-effect:non-scaling-stroke]";

/** A trailing glyph (submenu chevron, picked check): the copy's size and stroke, muted. */
export const MENU_TRAILING_ICON_CLASS =
  "size-[13px] shrink-0 text-[var(--text-muted)] [stroke-width:1.2px] [&_*]:[vector-effect:non-scaling-stroke]";

/** Root and nested panels grow out of, and shrink back into, the side they are anchored to. */
const PANEL_MOTION_CLASS =
  "origin-[var(--radix-dropdown-menu-content-transform-origin)] motion-safe:data-[state=open]:animate-menu-in motion-safe:data-[state=closed]:animate-menu-out";

/** A row's label truncates by default; `truncate={false}` wraps it instead (a long folder path). */
function labelClass(truncate: boolean) {
  return cn("min-w-0 flex-1", truncate ? "truncate" : "whitespace-normal break-words");
}

export type MenuContentProps = ComponentPropsWithRef<typeof DropdownMenu.Content> & {
  /**
   * Fires as the panel takes focus; `preventDefault()` stops Radix focusing
   * the panel itself, which is the only way to hand the first keystroke to a
   * control inside the menu (a filter input, say) instead of Radix's own
   * typeahead.
   *
   * Radix composes this at runtime but omits it from `MenuContentProps` as a
   * private prop, so the type is restored here rather than cast at each call
   * site.
   */
  onOpenAutoFocus?: (event: Event) => void;
};

/** The button that opened this menu: Radix labels the content with the trigger's id. */
function menuTriggerOf(content: EventTarget | null): HTMLElement | null {
  if (!(content instanceof HTMLElement)) return null;
  const trigger = document.getElementById(content.getAttribute("aria-labelledby") ?? "");
  return trigger instanceof HTMLElement && trigger.isConnected ? trigger : null;
}

/** True when an open dialog sits above this menu, i.e. one of its rows opened it (not a dialog the menu lives in). */
function openedDialog(content: EventTarget | null): boolean {
  if (!(content instanceof HTMLElement)) return false;
  const trigger = document.getElementById(content.getAttribute("aria-labelledby") ?? "");
  return [...document.querySelectorAll("[role=dialog][data-state=open],[role=alertdialog][data-state=open]")].some(
    (dialog) => !dialog.contains(content) && !(trigger && dialog.contains(trigger)),
  );
}

export function MenuContent({
  className,
  sideOffset = 6,
  collisionPadding = 8,
  onOpenAutoFocus,
  onCloseAutoFocus,
  onInteractOutside,
  ...props
}: MenuContentProps) {
  const container = useOverlayContainer();
  const openedByPointerRef = useRef(false);
  // Set on any press or focus outside the panel. Radix keeps a narrower flag (outside a non-modal
  // menu, or a right-click) that tells it to leave focus where the person put it; it is only
  // reset by Radix's own close handler, so ours may skip that handler only while this is false.
  const interactedOutsideRef = useRef(false);
  return (
    <DropdownMenu.Portal container={container}>
      <DropdownMenu.Content
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(PANEL_CLASS, PANEL_MOTION_CLASS, className)}
        // Radix runs onOpenAutoFocus at runtime but leaves it off the public type (see MenuContentProps).
        {...{
          onOpenAutoFocus: (event: Event) => {
            openedByPointerRef.current = lastInputWasPointer();
            interactedOutsideRef.current = false;
            onOpenAutoFocus?.(event);
          },
        }}
        onInteractOutside={(event) => {
          onInteractOutside?.(event);
          interactedOutsideRef.current = true;
        }}
        onCloseAutoFocus={(event) => {
          const interactedOutside = interactedOutsideRef.current;
          interactedOutsideRef.current = false;
          onCloseAutoFocus?.(event);
          if (event.defaultPrevented) return;
          // A row that opened a dialog hands focus to it. Sending focus back to the trigger would
          // only make the dialog's trap pull it in again, and that second move shows a focus ring
          // after a mouse click. The dialog returns focus to the trigger when it closes.
          if (openedDialog(event.currentTarget)) {
            event.preventDefault();
            return;
          }
          // Opened with the mouse: the trigger gets focus back without a ring, even when Escape
          // (a key) closed the menu. Opened from the keyboard, Radix's own return keeps the ring.
          // After a press or focus outside, Radix decides: it leaves focus wherever it landed
          // (a field clicked beside a non-modal menu) and resets its own bookkeeping.
          const trigger = menuTriggerOf(event.currentTarget);
          if (openedByPointerRef.current && !interactedOutside && trigger) {
            event.preventDefault();
            focusFor(trigger, true);
          }
        }}
        {...props}
      />
    </DropdownMenu.Portal>
  );
}

// Menu rows and labels leave `title` out on purpose: a hover hint is a <Tooltip>,
// which reaches keyboard users and translates.
export type MenuItemProps = Omit<ComponentPropsWithRef<typeof DropdownMenu.Item>, "title"> & {
  icon?: ReactNode;
  shortcut?: string;
  destructive?: boolean;
  truncate?: boolean;
  /** A pick-one row (a period, a filter): reserves the trailing check slot and fills it when true. */
  selected?: boolean;
};

export function MenuItem({
  icon,
  shortcut,
  destructive = false,
  truncate = true,
  selected,
  className,
  children,
  asChild = false,
  ...props
}: MenuItemProps) {
  // The icon, the label and the shortcut are this component's, not the caller's,
  // so they have to survive `asChild`. Radix slots onto exactly one element, and
  // an item that wraps its label in a truncating span is already three children -
  // handing that to the slot throws "failed to slot onto its children". So the
  // decoration is pushed *inside* the caller's element instead: the row keeps its
  // layout, and the whole row (icon and shortcut included) is the link or button
  // the caller asked for rather than a div with a link somewhere in it.
  const decorate = (label: ReactNode) => (
    <>
      {icon ? (
        <span aria-hidden className={cn(MENU_ICON_CLASS, destructive && "text-[var(--accent-red)]")}>
          {icon}
        </span>
      ) : null}
      <span className={labelClass(truncate)}>{label}</span>
      {shortcut ? <span className="shrink-0 text-small text-[var(--text-muted)]">{shortcut}</span> : null}
      {selected === undefined ? null : (
        <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">
          {selected ? <Check className={cn(MENU_TRAILING_ICON_CLASS, "text-[var(--text-primary)]")} /> : null}
        </span>
      )}
    </>
  );

  const slotted = asChild && isValidElement(children);
  const child = children as ReactElement<{ children?: ReactNode }>;

  return (
    <DropdownMenu.Item
      asChild={slotted}
      data-destructive={destructive || undefined}
      className={cn(MENU_ROW_CLASS, destructive ? DESTRUCTIVE_ROW_CLASS : "text-[var(--text-primary)]", className)}
      {...props}
    >
      {slotted ? cloneElement(child, undefined, decorate(child.props.children)) : decorate(children)}
    </DropdownMenu.Item>
  );
}

export type MenuSubTriggerProps = Omit<ComponentPropsWithRef<typeof DropdownMenu.SubTrigger>, "title"> & {
  icon?: ReactNode;
  /** What the nested section currently holds, so the row reads without opening it. */
  hint?: ReactNode;
};

export function MenuSubTrigger({ icon, hint, className, children, ...props }: MenuSubTriggerProps) {
  return (
    <DropdownMenu.SubTrigger
      className={cn(MENU_ROW_CLASS, "text-[var(--text-primary)] data-[state=open]:bg-[var(--bg-tertiary)]", className)}
      {...props}
    >
      {icon ? (
        <span aria-hidden className={MENU_ICON_CLASS}>
          {icon}
        </span>
      ) : null}
      {/* With a hint, the row's own name keeps its width and the hint truncates into what is left. */}
      <span className={cn("min-w-0 truncate", hint ? "max-w-full shrink-0" : "flex-1")}>{children}</span>
      {hint ? <span className="min-w-0 flex-1 truncate text-right text-small text-[var(--text-muted)]">{hint}</span> : null}
      <ChevronRight aria-hidden className={MENU_TRAILING_ICON_CLASS} />
    </DropdownMenu.SubTrigger>
  );
}

export function MenuSubContent({
  className,
  sideOffset = 4,
  collisionPadding = 8,
  ...props
}: ComponentPropsWithRef<typeof DropdownMenu.SubContent>) {
  const container = useOverlayContainer();
  return (
    <DropdownMenu.Portal container={container}>
      <DropdownMenu.SubContent
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(PANEL_CLASS, PANEL_MOTION_CLASS, className)}
        {...props}
      />
    </DropdownMenu.Portal>
  );
}

export type MenuRadioItemProps = Omit<ComponentPropsWithRef<typeof DropdownMenu.RadioItem>, "title"> & {
  truncate?: boolean;
  icon?: ReactNode;
};

export function MenuRadioItem({ className, children, truncate = true, icon, ...props }: MenuRadioItemProps) {
  return (
    <DropdownMenu.RadioItem className={cn(MENU_ROW_CLASS, "text-[var(--text-primary)]", className)} {...props}>
      {icon ? (
        <span aria-hidden className={MENU_ICON_CLASS}>
          {icon}
        </span>
      ) : null}
      <span className={labelClass(truncate)}>{children}</span>
      <span aria-hidden className="flex size-4 shrink-0 items-center justify-center">
        <DropdownMenu.ItemIndicator>
          <Check className={cn(MENU_TRAILING_ICON_CLASS, "text-[var(--text-primary)]")} />
        </DropdownMenu.ItemIndicator>
      </span>
    </DropdownMenu.RadioItem>
  );
}

export type MenuCheckboxItemProps = Omit<ComponentPropsWithRef<typeof DropdownMenu.CheckboxItem>, "title"> & {
  hint?: ReactNode;
};

export function MenuCheckboxItem({ className, children, hint, checked, onSelect, ...props }: MenuCheckboxItemProps) {
  const on = checked === true;
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}
      onSelect={(event) => {
        event.preventDefault();
        onSelect?.(event);
      }}
      className={cn(MENU_ROW_CLASS, "text-[var(--text-primary)]", className)}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-solid transition-colors duration-fast ease-out",
          on
            ? "border-[var(--accent-blue)] bg-[var(--accent-blue)] text-[var(--text-inverse)]"
            : "border-[var(--border-default)] bg-[var(--bg-primary)]",
        )}
      >
        {on ? <Check className="size-[11px]" strokeWidth={3.2} /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {hint ? <span className="shrink-0 text-small tabular-nums text-[var(--text-muted)]">{hint}</span> : null}
    </DropdownMenu.CheckboxItem>
  );
}

export type MenuSwitchItemProps = Omit<ComponentPropsWithRef<typeof DropdownMenu.CheckboxItem>, "title">;

/**
 * A row whose whole surface flips a switch. The track is decoration: the row
 * itself is the `menuitemcheckbox`, so there is no control nested inside a
 * control. Toggling never closes the menu, since a switch is something you
 * come back to.
 */
export function MenuSwitchItem({ className, children, checked, onSelect, ...props }: MenuSwitchItemProps) {
  return (
    <DropdownMenu.CheckboxItem
      checked={checked}
      onSelect={(event) => {
        event.preventDefault();
        onSelect?.(event);
      }}
      className={cn(MENU_ROW_CLASS, "gap-3 text-[var(--text-primary)]", className)}
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <SwitchTrack on={checked === true} size="sm" />
    </DropdownMenu.CheckboxItem>
  );
}

export type MenuScrollProps = ComponentPropsWithRef<"div"> & {
  /** Rows shown before the section scrolls. */
  maxRows?: number;
  /** Height of one row in this section; rows with a 24px glyph run taller. */
  rowHeight?: number;
};

/**
 * A menu section that stops growing after `maxRows` and scrolls.
 *
 * The box is a half row taller than the rows it shows. Cut flush at ten rows
 * the section ends on a row boundary, the scroll-edge fade lands on the gap
 * between rows, and a full list is indistinguishable from a list of exactly
 * ten; the half row spends 16px to make the eleventh row visibly fade out
 * under the edge, which is the whole cue that there is more below.
 */
export function MenuScroll({
  maxRows = MENU_SECTION_MAX_ROWS,
  rowHeight = MENU_ROW_HEIGHT_PX,
  className,
  style,
  ...props
}: MenuScrollProps) {
  return (
    <ScrollFade
      className={cn("overflow-y-auto overscroll-contain", className)}
      style={{ maxHeight: (maxRows + 0.5) * rowHeight, ...style }}
      {...props}
    />
  );
}

export function MenuLabel({ className, ...props }: Omit<ComponentPropsWithRef<typeof DropdownMenu.Label>, "title">) {
  return (
    <DropdownMenu.Label
      className={cn("truncate px-2.5 pb-[3px] pt-[5px] text-small text-[var(--text-muted)]", className)}
      {...props}
    />
  );
}

/** Inset to the text, so a divider groups rows instead of cutting the panel in two. */
export const MENU_SEPARATOR_CLASS = "mx-2.5 my-[5px] h-[var(--stroke-border)] shrink-0 bg-[var(--border-subtle)]";

export function MenuSeparator({ className, ...props }: ComponentPropsWithRef<typeof DropdownMenu.Separator>) {
  return <DropdownMenu.Separator className={cn(MENU_SEPARATOR_CLASS, className)} {...props} />;
}
