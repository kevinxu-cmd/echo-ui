import { createContext, useRef, type ReactNode } from "react";

import { applyVisibleOrder, resolveSectionOrder, sameOrder } from "~/lib/panel-layout";
import { usePanelSections } from "~/lib/panel-layout-store";
import { NAV_GROUP_ATTR, useNavReorder } from "~/lib/use-nav-reorder";
import { cn } from "~/utils/cn";

export type PanelSectionHandleProps = {
  onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
};

export type PanelSectionSlot = {
  /** Marks the section for the reorder geometry (see `useNavReorder`). */
  attrs: Record<string, string>;
  collapsed: boolean;
  onToggle: () => void;
  /** `null` while there is nothing to reorder against. */
  handleProps: PanelSectionHandleProps | null;
  dragging: boolean;
  /** Lets each section hand its visible name to the live region. */
  registerLabel: (label: string) => void;
};

/** Set by `PanelSections` around each section; a bare `PanelSection` reads `null` and renders static. */
export const PanelSectionSlotContext = createContext<PanelSectionSlot | null>(null);

/**
 * A panel's stack of sections, in the order the reader arranged them, with the
 * ones they collapsed folded.
 *
 * `order` is every section the panel can ever show, in the order the app ships
 * them; `sections` is what to render for each right now, where `null` /
 * `undefined` / `false` means "not on this panel at the moment" (no last run,
 * no error). The arrangement is saved per `panel` id, so every run overview
 * shares one arrangement, every agent inspector another.
 *
 * Reordering is the sidebar's own gesture (`useNavReorder`): each section is a
 * group with no rows, grabbed by the handle `PanelSection` draws in its header.
 * The hook measures `offsetTop` between siblings, so the sections must be this
 * container's direct DOM children - `PanelSection` renders exactly one element.
 */
export function PanelSections<K extends string>({
  panel,
  order,
  sections,
  className,
}: {
  panel: string;
  order: readonly K[];
  sections: Partial<Record<K, ReactNode>>;
  className?: string;
}) {
  const [saved, setSaved] = usePanelSections(panel);
  const full = resolveSectionOrder(order, saved.order);
  const visible = full.filter((key) => {
    const node = sections[key as K];
    return node != null && node !== false;
  });
  const labelsRef = useRef(new Map<string, string>());

  const { navRef, dragging, announcement, groupHandleProps } = useNavReorder({
    layout: visible.map((key) => ({ key, items: [] })),
    enabled: visible.length > 1,
    onChange: (next) => {
      const nextFull = applyVisibleOrder(full, next.map((group) => group.key));
      // An order that matches the shipped one is stored as "never rearranged",
      // so the panel goes on tracking the design rather than freezing today's copy.
      setSaved({ order: sameOrder(nextFull, order) ? [] : nextFull, collapsed: saved.collapsed });
    },
    groupName: (key) => labelsRef.current.get(key) ?? key,
  });

  const toggle = (key: string) =>
    setSaved({
      order: saved.order,
      collapsed: saved.collapsed.includes(key)
        ? saved.collapsed.filter((entry) => entry !== key)
        : [...saved.collapsed, key],
    });

  return (
    <>
      <div
        ref={(el) => {
          navRef.current = el;
        }}
        // Positioned so every section measures against this container: the drop
        // geometry is all `offsetTop`, comparable only between siblings that
        // share an offset parent.
        className={cn("relative flex shrink-0 flex-col", className)}
      >
        {visible.map((key) => (
          <PanelSectionSlotContext.Provider
            key={key}
            value={{
              attrs: { [NAV_GROUP_ATTR]: key },
              collapsed: saved.collapsed.includes(key),
              onToggle: () => toggle(key),
              handleProps: visible.length > 1 ? groupHandleProps(key) : null,
              dragging: dragging?.kind === "group" && dragging.key === key,
              registerLabel: (label) => labelsRef.current.set(key, label),
            }}
          >
            {sections[key as K]}
          </PanelSectionSlotContext.Provider>
        ))}
      </div>
      {/* Outside the list, because the list's children are what moves. Neither
          the drag nor its arrow-key twin moves focus or changes a label, so this
          is how a screen reader learns where a section landed. */}
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  );
}
