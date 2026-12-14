import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import { SettingsModal } from "~/components/template/settings-modal";
import { GlobalSearchModal } from "~/components/template/global-search-modal";
import { PrioritySidebar } from "~/components/priority/priority-sidebar";
import { SidebarPinnedList, useSidebarPins } from "~/components/template/sidebar-pinned";
import { Badge } from "~/components/ui/atoms/badge";
import { Button } from "~/components/ui/atoms/button";
import { LogomarkEchoStatic } from "~/components/ui/atoms/logomark-echo";
import { NavGroup } from "~/components/ui/molecules/nav-group";
import { NavItem } from "~/components/ui/molecules/nav-item";
import { ResizeHandle } from "~/components/ui/molecules/resize-handle";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { UserMenu } from "~/components/ui/organisms/user-menu";
import { resolveUserAvatarSources, UserAvatar } from "~/components/template/user-avatar";
import { clearIngest } from "~/components/dataroom/dataroom-jobs";
import { chatHref, runsHref } from "~/lib/chat-routes";
import {
  SIDEBAR_MIN_WIDTH_PX,
  SIDEBAR_COLLAPSED_WIDTH_PX,
  SIDEBAR_DEFAULT_WIDTH_PX,
  SIDEBAR_MAX_WIDTH_PX,
} from "~/lib/panel-layout";
import { setSidebarWidth, useSidebarWidth } from "~/lib/panel-layout-store";
import { isApplePlatform, shortcutHintLabel } from "~/lib/shortcut-hint";
import {
  clearPriority,
  closePriority,
  getPrioritySnapshot,
  getPriorityServerSnapshot,
  openPriority,
  subscribePriority,
} from "~/lib/priority-store";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import {
  closeGlobalSearch,
  getSearchOverlaySnapshot,
  getSearchOverlayServerSnapshot,
  subscribeSearchOverlay,
  toggleGlobalSearch,
} from "~/lib/search-overlay-store";
import { warmGlobalSearch } from "~/lib/search-warm";
import { AGENT_LIBRARY_BASE_PATH, agentLibraryPath, LIBRARY_PAGE_COPY, LIBRARY_PAGES } from "~/lib/tool-agent";
import { reconcileNavLayout, sameNavLayout, type NavLayout } from "~/lib/nav-order";
import {
  getNavOrderServerSnapshot,
  getNavOrderSnapshot,
  setNavOrder,
  subscribeNavOrder,
} from "~/lib/nav-order-store";
import { SIDEBAR_ICON_STROKE, SIDEBAR_SECTION_ICON_STROKE } from "~/lib/sidebar-constants";
import { NAV_GROUP_ATTR, NAV_ROW_ATTR, useNavReorder } from "~/lib/use-nav-reorder";
import { cn } from "~/utils/cn";

/** Exported so the test asserts the same strings the component renders. */
export function priorityBellLabel(count: number): string {
  if (count === 0) return "Priority, nothing needs attention";
  if (count === 1) return "Priority, 1 item needs attention";
  return `Priority, ${count} items need attention`;
}

/**
 * Shared app chrome: logo header, collapse, primary nav (Home, the Chat
 * action, and the six destinations of the IA map under their group names),
 * user footer.
 * Each route passes `children` for route-specific content below that nav (recents, domains, etc.).
 */
type SidebarNavEntry = {
  /**
   * The English name, and the destination's identity: a saved arrangement
   * (`nav-order-store`) and the drag geometry both key rows by it, so it must
   * not change with the display language. What the reader sees is
   * `t(i18nKey, label)`, resolved at render.
   */
  label: string;
  i18nKey: string;
  icon: Lucide.LucideIcon | typeof ChatActionMark;
  to: string;
  state?: unknown;
  children?: SidebarNavChild[];
};

type SidebarNavChild = { i18nKey: string; fallback: string; to: string; end?: boolean };

/**
 * A divided run of destinations, headed by the name of what it collects.
 *
 * The named groups are the Figma nav (frame
 * 7323:5492), which keeps §11's order but stops asking a divider alone to
 * carry the grouping: each run now says what it is for. A group without a
 * `label` is a run the design leaves unnamed.
 *
 * `key` is the run's identity in a reader's saved arrangement, which is why it
 * is a slug and not the label: a group can be renamed without stranding every
 * arrangement that mentions it, and the unnamed run needs an identity too.
 */
type SidebarNavGroup = {
  key: string;
  label?: string;
  i18nKey?: string;
  items: SidebarNavEntry[];
};

// The nav is the IA map's order, read top to bottom (audit doc §11), with the
// Figma nav's group names over it. Home opens the nav, then Work (Chat, Runs),
// the pillar that builds, the pillar that observes, the pillars that ground and
// supply. Settings stays in the user footer.
//
// The glyphs are picked for ink as well as meaning. Every icon here is drawn at
// one stroke, so what separates a heavy row from a light one is how much line
// the glyph packs into its box - and a glyph carrying two subjects at once, or
// one drawn much narrower than its neighbours, breaks the rail even though its
// stroke is identical. Measured as covered area inside the 18px box, this set
// now fills 29-38% of each glyph's own bounding box, against House's 35% at the
// top of the rail; before, the same measure ran 24-45%. What that replaced:
// BookUser filled 45% (a full-height book plus a person inside it, its 3px head
// closing up into a dot), Database 41%, LineChart only 24%, and Plug was 10.3px
// wide where everything else is 15-16. Judge a replacement against its own
// group first - Agents sits beside Workflows, and that pairing is where the old
// mismatch showed. Where a row is recognised by its metaphor, stay inside it
// and change the variant, the way Audit Logs went LineChart to ChartArea.
const NAV_GROUPS: SidebarNavGroup[] = [
  {
    key: "work",
    label: "Work",
    i18nKey: "nav.work",
    items: [
      {
        label: "Chat",
        i18nKey: "nav.chat",
        icon: ChatActionMark,
        to: chatHref(),
        state: { freshChat: true },
      },
      { label: "Runs", i18nKey: "nav.runs", icon: Lucide.Play, to: runsHref() },
    ],
  },
  // Agents is one library - the map keeps both primitives in it, split by type
  // filters rather than by two nav entries - and Workflows closes the group.
  {
    key: "build",
    label: "Build",
    i18nKey: "nav.build",
    items: [
      // Bot rather than BookUser: it names the thing instead of the shelf it
      // sits on, and at 31% fill it finally matches the Workflows glyph under
      // it (29%) instead of running 16 points denser than its own groupmate.
      {
        label: "Agents",
        i18nKey: "nav.agents",
        icon: Lucide.Bot,
        to: AGENT_LIBRARY_BASE_PATH,
        children: [
          ...LIBRARY_PAGES.map((page) => ({
            i18nKey: LIBRARY_PAGE_COPY[page].title.key,
            fallback: LIBRARY_PAGE_COPY[page].title.fallback,
            to: agentLibraryPath(page),
          })),
        ],
      },
      { label: "Workflows", i18nKey: "nav.workflows", icon: Lucide.Workflow, to: "/workflow" },
    ],
  },
  // What the Build group produces - chat sessions, workflow runs, tool calls,
  // human approvals - read back as a record.
  {
    key: "observability",
    label: "Observability",
    i18nKey: "nav.observability",
    // ChartArea keeps the chart. Trading it for History was tried and reverted:
    // a chart is what this row is recognised by, and that is not negotiable
    // against ink. What is negotiable is which chart - LineChart's bare axis
    // and hairline was the thinnest glyph in the rail at 24% fill, light enough
    // that the row read as disabled, while ChartArea draws the same axis and
    // the same curve and fills underneath it, which lands at 34% against
    // House's 35%. Same silhouette, ten points of ink, no change of meaning.
    items: [
      {
        label: "Audit Logs",
        i18nKey: "nav.auditLogs",
        icon: Lucide.ChartArea,
        to: "/audit-logs",
        children: [
          { i18nKey: "nav.auditLogsOverview", fallback: "Overview", to: "/audit-logs", end: true },
          { i18nKey: "nav.auditLogsChats", fallback: "Chat logs", to: "/audit-logs/chats" },
          { i18nKey: "nav.auditLogsWorkflowRuns", fallback: "Run logs", to: "/audit-logs/workflows" },
        ],
      },
    ],
  },
  // What feeds the agents: the corpus that grounds them and the connectors
  // they reach through. Connections keeps its own page (`/connections`, which
  // is also the OAuth landing); the Settings panel manages the same list for
  // people who are already in Settings.
  {
    key: "sources",
    label: "Sources",
    i18nKey: "nav.sources",
    items: [
      // FolderOpen rather than Database: the dataroom holds documents people
      // recognise as files, not rows, and the stacked-ellipse cylinder was
      // three full-width curves in one box (41% fill). Blocks rather than Plug
      // or Cable: a connection here is a whole capability the app gains, not a
      // wire, and the interlocking squares say that in a glyph that fills its
      // box - Plug is drawn 10.3px wide against 15-16 for every other glyph, so
      // the row read small and thin no matter what its stroke was, and Cable's
      // two loose ends read as a lead lying on a desk rather than a piece
      // slotted into place.
      { label: "Dataroom", i18nKey: "nav.dataroom", icon: Lucide.FolderOpen, to: "/dataroom" },
      { label: "Connections", i18nKey: "nav.connections", icon: Lucide.Blocks, to: "/connections" },
    ],
  },
  { key: "pinned", label: "Pinned", i18nKey: "sidebar.pinned", items: [] },
];

const PINNED_GROUP_KEY = "pinned";
const LOCKED_GROUPS = [PINNED_GROUP_KEY];

function keepPinnedGroup(next: NavLayout, full: NavLayout): NavLayout {
  const at = full.findIndex((group) => group.key === PINNED_GROUP_KEY);
  if (at < 0 || next.some((group) => group.key === PINNED_GROUP_KEY)) return next;
  const before = full[at - 1]?.key;
  const index = before ? next.findIndex((group) => group.key === before) + 1 : 0;
  return [...next.slice(0, index), full[at], ...next.slice(index)];
}

export const SIDEBAR_NAV_ITEMS: SidebarNavEntry[] = NAV_GROUPS.flatMap((group) => group.items);

/**
 * The order the app ships, and the two lookups that turn a saved arrangement -
 * which is nothing but keys and labels - back into something renderable.
 *
 * Splitting it this way is what keeps a stored arrangement from going stale:
 * everything mutable about a destination (its icon, its route, the name of its
 * group) is read from `NAV_GROUPS` at render time, so a release can change any
 * of it without touching a single reader's saved nav.
 */
const DEFAULT_NAV_LAYOUT: NavLayout = NAV_GROUPS.map((group) => ({
  key: group.key,
  items: group.items.map((item) => item.label),
}));
const NAV_ENTRIES = new Map(
  NAV_GROUPS.flatMap((group) => group.items.map((item) => [item.label, item] as const)),
);
const NAV_GROUP_LABELS = new Map(NAV_GROUPS.map((group) => [group.key, group.label] as const));
const NAV_GROUP_I18N_KEYS = new Map(NAV_GROUPS.map((group) => [group.key, group.i18nKey] as const));

/**
 * The design draws the rule inside a 16px band rather than as a margin, so the
 * space above and below it is the same whether a group label follows or not.
 */
function NavDivider({ groupKey, collapsed }: { groupKey: string; collapsed: boolean }) {
  return (
    <div
      aria-hidden
      // The group boundary is the band, not the rule inside it: with the rule
      // commented out the band still separates the runs, so the marker the
      // grouping test reads has to be the band itself. Keyed on an attribute
      // rather than the class list so retuning the spacing cannot silently
      // erase the boundary the IA depends on.
      data-nav-divider=""
      // The band opens its group's run, so it travels with it: a group being
      // dragged has to carry its own leading space or the two runs either side
      // of it end up sharing one band and the rail collapses as it passes.
      {...{ [NAV_GROUP_ATTR]: groupKey }}
      className={`relative flex h-[8px] shrink-0 items-center ${collapsed ? "w-8" : "self-stretch"}`}
    >
      {/* <hr className="w-full border-t border-solid border-border-subtle" /> */}
    </div>
  );
}

/**
 * Names the run of destinations below it, and carries the handle that moves the
 * whole run. Hidden when the rail is icons-only.
 *
 * The handle is Figma 7358:5406: a 12px `ChevronsUpDown` held against the
 * header's trailing edge, 6px in rather than the label's 8px, showing only
 * while the header is hovered or the handle itself has focus. It is drawn at
 * `SIDEBAR_SECTION_ICON_STROKE` rather than the design's flat 1px because the
 * rest of this rail matches an icon's stroke to the stem of the type beside it,
 * and 12px `text-small` stems at 1.104px - a tenth of a pixel the design would
 * not have drawn by hand, and the difference between the glyph reading as part
 * of the label and reading as a lighter object parked next to it.
 *
 * The row stays at the 22px the unhovered headers already use. Figma draws this
 * one at 24 because the variant carrying the icon was given even padding, but
 * growing a header by 2px the moment a pointer crosses it would shunt every row
 * under it down and back - a layout shift, not a hover state. The handle's own
 * hit area is grown instead: 4px of padding pulled back by 4px of negative
 * margin, so it is a 20px target sitting in exactly the 12px the design drew.
 */
function NavGroupHeader({
  groupKey,
  label,
  dragging,
  handleProps,
}: {
  groupKey: string;
  label: string;
  dragging: boolean;
  handleProps: {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => void;
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  };
}) {
  const { t } = useTranslation();
  return (
    <div
      {...{ [NAV_GROUP_ATTR]: groupKey }}
      className="group/nav-header relative flex shrink-0 items-center justify-between pb-[2px] pl-[8px] pr-[6px] pt-[4px]"
    >
      <span className="truncate text-small leading-[16px] text-[var(--text-secondary)]">
        {label}
      </span>
      <Tooltip label={t("sidebar.dragToMove", "Drag to move {{label}}", { label })} side="right" delayDuration={500}>
        <button
          type="button"
          aria-label={t("sidebar.reorderGroup", "Reorder {{label}}. Press the up and down arrow keys to move it.", { label })}
          {...handleProps}
          className={cn(
            // 20px border-box less 4px of padding leaves the design's 12px of
            // content; the matching negative margin gives that 12px back to the
            // layout, so the glyph lands on the header's 6px trailing inset
            // exactly as if the button were 12px square - but with a target
            // eight pixels wider than the mark it draws.
            "-m-[4px] flex size-[20px] shrink-0 touch-none items-center justify-center rounded-[4px] p-[4px]",
            "opacity-0 transition-[opacity,color] duration-base ease-out",
            // The design's colour is #64748B at 60%, which is exactly
            // `--text-muted` at 60% - but 60% of it over this rail lands at
            // 2.3:1 against `--bg-secondary`, under the 3:1 WCAG asks of the
            // visual information that identifies a control. The token is taken
            // at full instead (4.6:1), which keeps the design's intent that the
            // handle read lighter than the name beside it - `--text-muted` is
            // still the lighter of the two in both themes - and leaves the
            // reveal to opacity alone rather than splitting it over two
            // properties. Its own hover then steps up to the label's own ink.
            "cursor-grab text-[var(--text-muted)] hover:text-[var(--text-secondary)]",
            "focus-visible:opacity-100 focus-visible:shadow-[var(--shadow-focus)] focus-visible:outline-none",
            "group-hover/nav-header:opacity-100",
            // Nothing hovers on a touch screen, so the affordance cannot be
            // spent on hover there.
            "[@media(hover:none)]:opacity-100",
            dragging && "cursor-grabbing text-[var(--text-secondary)] opacity-100",
          )}
        >
          <Lucide.ChevronsUpDown
            className="size-[12px]"
            size={12}
            strokeWidth={SIDEBAR_SECTION_ICON_STROKE}
            absoluteStrokeWidth
            aria-hidden
          />
        </button>
      </Tooltip>
    </div>
  );
}

/**
 * The Chat row's mark: the design's outlined square-plus (Figma 7323:5555),
 * a rounded square around the plus glyph.
 *
 * Both strokes are drawn in one SVG rather than as a CSS border around a
 * Lucide icon. A fractional `border-[Npx]` is floored to whole device pixels -
 * 2.6 at 2x becomes 2, so the frame would render at 1px while the plus kept its
 * true weight, and the square would read visibly thinner than the glyph it
 * holds. Stroking both in the same coordinate space makes them the same weight
 * at every DPR.
 *
 * Geometry is the design's, drawn in its 18-unit box and held to its outer
 * measurements rather than to its path numbers: the square's outer edge is 16
 * units and its outer corner radius 6, and since a stroke straddles its path
 * both are inset by half the stroke. The plus arms span 7.47 units about the
 * centre, as the exported glyph does. The box renders at the rail's 17px icon
 * size, so the stroke is set in units that land on SIDEBAR_ICON_STROKE pixels.
 */
const CHAT_MARK_PX = 17;
const CHAT_MARK_STROKE = (SIDEBAR_ICON_STROKE * 18) / CHAT_MARK_PX;
const CHAT_MARK_INSET = CHAT_MARK_STROKE / 2;
function ChatActionMark() {
  return (
    <svg
      className="size-[17px] shrink-0 text-[var(--text-primary)]"
      viewBox="0 0 18 18"
      width={CHAT_MARK_PX}
      height={CHAT_MARK_PX}
      fill="none"
      stroke="currentColor"
      strokeWidth={CHAT_MARK_STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect
        x={1 + CHAT_MARK_INSET}
        y={1 + CHAT_MARK_INSET}
        width={16 - CHAT_MARK_STROKE}
        height={16 - CHAT_MARK_STROKE}
        rx={6 - CHAT_MARK_INSET}
      />
      <path d="M5.265 9h7.47M9 5.265v7.47" />
    </svg>
  );
}

function SidebarPrimaryNav({
  sidebarCollapsed,
  searchOpen,
  onOpenSearch,
  shortcutHint,
}: {
  sidebarCollapsed: boolean;
  /** Global search overlay state. This rail came from main, where search was a
   *  chat-only modal behind ⌘K; the overlay that replaced it is app-wide and
   *  earns a visible row, so the rail takes it as props rather than owning it. */
  searchOpen: boolean;
  onOpenSearch: () => void;
  shortcutHint: string;
}) {
  const { t } = useTranslation();

  // What the app ships is the order; what the reader saved is an override on
  // top of it, reconciled at render so a release that adds or moves a
  // destination is never hidden by a stale arrangement.
  const saved = useSyncExternalStore(
    subscribeNavOrder,
    getNavOrderSnapshot,
    getNavOrderServerSnapshot,
  );
  const fullLayout = useMemo(() => reconcileNavLayout(DEFAULT_NAV_LAYOUT, saved), [saved]);
  const sidebarPins = useSidebarPins();
  const showPinned = sidebarPins.pins.length > 0 && !sidebarCollapsed;
  const layout = useMemo(
    () => (showPinned ? fullLayout : fullLayout.filter((group) => group.key !== PINNED_GROUP_KEY)),
    [fullLayout, showPinned],
  );

  // Reordering needs the headers to grab and the group names to move between,
  // and the icons-only rail has neither.
  const reorderable = !sidebarCollapsed;
  const { navRef, dragging, announcement, groupHandleProps, rowProps } = useNavReorder({
    layout,
    enabled: reorderable,
    // An arrangement that matches the shipped one is not an arrangement: it is
    // stored as "never rearranged", so a reader who drags a row out and back
    // goes on tracking the design rather than freezing today's copy of it.
    onChange: (update) => {
      const next = keepPinnedGroup(update, fullLayout);
      setNavOrder(sameNavLayout(next, DEFAULT_NAV_LAYOUT) ? null : next);
    },
    lockedGroups: LOCKED_GROUPS,
    groupName: (key) => {
      const label = NAV_GROUP_LABELS.get(key);
      const i18nKey = NAV_GROUP_I18N_KEYS.get(key);
      return label ? (i18nKey ? t(i18nKey, label) : label) : key;
    },
  });

  const renderItem = ({ label, i18nKey, icon: Icon, to, state, children }: SidebarNavEntry) => {
    const icon = (
      <Icon className="size-[17px]" size={17} strokeWidth={SIDEBAR_ICON_STROKE} absoluteStrokeWidth aria-hidden />
    );
    if (children?.length) {
      return (
        <NavGroup
          key={label}
          to={to}
          label={t(i18nKey, label)}
          icon={icon}
          collapsed={sidebarCollapsed}
          items={children.map((child) => ({ to: child.to, end: child.end, label: t(child.i18nKey, child.fallback) }))}
        />
      );
    }
    return (
      <NavItem
        key={label}
        to={to}
        end={false}
        state={state}
        collapsed={sidebarCollapsed}
        label={t(i18nKey, label)}
        icon={icon}
        tour={`nav${to.replaceAll("/", "-")}`}
      />
    );
  };

  /**
   * A row inside a group. When the rail can be rearranged the row is wrapped,
   * because the wrapper is what the drag translates and what the drop geometry
   * measures - keeping all of that off `NavItem` leaves the row itself the same
   * component the rest of the app renders.
   */
  const renderRow = (groupKey: string, label: string) => {
    const entry = NAV_ENTRIES.get(label);
    if (!entry) return null;
    if (!reorderable) return renderItem(entry);
    const isDragging = dragging?.kind === "row" && dragging.key === label;
    return (
      <div
        key={label}
        {...{ [NAV_GROUP_ATTR]: groupKey, [NAV_ROW_ATTR]: label }}
        {...rowProps(label)}
        className={cn(
          "relative w-full rounded-md",
          // Picked up: the row rides above its neighbours on the rail's own
          // hover fill, so the thing under the pointer reads as one object
          // lifted off the list rather than a link that has come loose.
          isDragging && "z-10 bg-[var(--bg-elevated)] shadow-elevation-1",
        )}
      >
        {renderItem(entry)}
      </div>
    );
  };

  return (
    <>
      <nav
        ref={navRef}
        // Positioned so every child measures against the nav itself: the drop
        // geometry is all `offsetTop`, which is only comparable between siblings
        // that share an offset parent.
        className={`relative flex shrink-0 flex-col justify-center gap-[2px] pb-[4px] ${sidebarCollapsed ? "min-w-0 items-center " : "self-stretch "}`}
        // A row is a link, and a browser lets you drag a link by default. That
        // native drag would race the pointer gesture that moves the row, so it is
        // refused for the whole rail rather than per row.
        onDragStart={(event) => event.preventDefault()}
      >
        {/* Home is the front door (§11): needs-attention, pick up where you left
            off, start a task, onboarding. It lives at /home while the surface is
            a mock; when it ships it takes over `/` and today's chat index moves
            behind the Chat row in Work below. */}
        {renderItem({ label: "Home", i18nKey: "nav.home", icon: Lucide.House, to: "/home" })}
        {/* Search is app-wide here, not the chat-only modal this rail shipped
            with, so it gets a row instead of hiding behind the shortcut. The
            hint stays on the row because the shortcut is the faster path once
            you know it exists. */}
        <Tooltip
          label={t("nav.search", "Search")}
          side="right"
          delayDuration={0}
          disabled={!sidebarCollapsed}
        >
          <Button
            variant="secondary"
            size={sidebarCollapsed ? "icon" : "md"}
            onClick={onOpenSearch}
            aria-label={t("nav.search", "Search")}
            aria-expanded={searchOpen}
            className={cn(
              "hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)]",
              sidebarCollapsed
                ? "size-8"
                : "h-8 w-full justify-start gap-[8px] px-[8px] font-normal",
            )}
            leftIcon={
              // Drawn at 19 to match the other glyphs' optical weight, but laid out as 17 like
              // every other row's icon, so the label lines up with theirs.
              <Lucide.Search className="-mx-px size-[19px]" size={19} strokeWidth={1.4} absoluteStrokeWidth aria-hidden />
            }
          >
            {!sidebarCollapsed && (
              <>
                <span className="flex-1 truncate text-left">{t("nav.search", "Search")}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
                  {shortcutHint}
                </span>
              </>
            )}
          </Button>
        </Tooltip>
        {/* One flat keyed list rather than a fragment per group, so a row
            crossing a group boundary is a move within a list React already
            keys - which keeps the same DOM node, and with it the focus of
            whoever is moving the row by keyboard. Nested per-group fragments
            tear the row down on one side and build a new one on the other,
            dropping focus to the document on every hop. */}
        {layout.flatMap((group) => {
          const label = NAV_GROUP_LABELS.get(group.key);
          const i18nKey = NAV_GROUP_I18N_KEYS.get(group.key);
          return [
            <NavDivider
              key={`divider:${group.key}`}
              groupKey={group.key}
              collapsed={sidebarCollapsed}
            />,
            // A named group keeps its header even with nothing under it: a
            // reader can drag its last row away, and the header is both the
            // only way to get one back and the only record that the group is
            // still theirs to fill.
            label && !sidebarCollapsed ? (
              <NavGroupHeader
                key={`header:${group.key}`}
                groupKey={group.key}
                label={i18nKey ? t(i18nKey, label) : label}
                dragging={dragging?.kind === "group" && dragging.key === group.key}
                handleProps={groupHandleProps(group.key)}
              />
            ) : null,
            ...group.items.map((item) => renderRow(group.key, item)),
            group.key === PINNED_GROUP_KEY ? (
              <div key="pinned:list" {...{ [NAV_GROUP_ATTR]: group.key }} className="w-full">
                <SidebarPinnedList {...sidebarPins} />
              </div>
            ) : null,
          ];
        })}
      </nav>
      {/* Outside the nav, because the nav's children are the reorderable list and
          this is not one of them. Reordering is a pointer gesture with a keyboard
          twin, and neither one moves focus or changes a label, so saying where a
          row landed is the only way a screen reader learns that it did. */}
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </>
  );
}

export type AppSidebarUser = {
  firstName?: string;
  lastName?: string;
  email?: string;
  avatarUrl?: string;
  avatarFallbackUrl?: string;
};

export type AppSidebarProps = {
  sidebarCollapsed: boolean;
  onToggleCollapsed: () => void;
  user: AppSidebarUser;
  /** Route-specific block under the five primary controls (shown when not collapsed). */
  children?: ReactNode;
  /** Called when Settings closes, so the page can refresh data that Settings may have changed, such as teams. */
  onSettingsClose?: () => void;
};

/**
 * The app's left sidebar on every page: search, the navigation in groups the
 * reader can reorder, the Priority bell, the page's own section of recent items
 * (`children`), and the user menu. Entries with pages of their own, such as
 * Agents and Audit Logs, expand to list those pages. It collapses to a rail of
 * icons, and it opens Settings and global search.
 */
export function AppSidebar({
  sidebarCollapsed,
  onToggleCollapsed,
  user,
  children,
  onSettingsClose,
}: AppSidebarProps) {
  const { t } = useTranslation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const savedWidth = useSidebarWidth();
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const width = Math.min(Math.max(dragWidth ?? savedWidth, SIDEBAR_MIN_WIDTH_PX), SIDEBAR_MAX_WIDTH_PX);
  // The default is stored as "never resized", so the sidebar goes on tracking it.
  const saveWidth = (next: number) => setSidebarWidth(next === SIDEBAR_DEFAULT_WIDTH_PX ? null : next);
  /**
   * Apple-vs-not is a navigator read, so it cannot happen during SSR: React 19
   * does not patch text on a hydration mismatch. "⌘K" is the server value and
   * the swap costs one frame on the minority platform.
   */
  const [shortcutHint, setShortcutHint] = useState(() => shortcutHintLabel("K", true));
  const [avatarCacheKey, setAvatarCacheKey] = useState(0);
  const [orgName, setOrgName] = useState<string | null>(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const logoutFormRef = useRef<HTMLFormElement>(null);
  const priority = useSyncExternalStore(
    subscribePriority,
    getPrioritySnapshot,
    getPriorityServerSnapshot,
  );
  /** In a module store rather than component state: the Chat page's "See all
   *  chats" button opens this overlay with a facet preselected and is not a
   *  descendant of this component, and every route mounts its own AppSidebar so component state
   *  here would reset on navigation. */
  const search = useSyncExternalStore(
    subscribeSearchOverlay,
    getSearchOverlaySnapshot,
    getSearchOverlayServerSnapshot,
  );
  const priorityCount = priority.items.length;

  const loadOrgName = useCallback(async () => {
    try {
      const res = await fetch("/api/entity/org", { credentials: "same-origin" });
      const body = await res.json();
      if (body?.ok && body.data?.org_name) setOrgName(body.data.org_name);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadOrgName(); }, [loadOrgName]);

  useEffect(() => {
    setShortcutHint(shortcutHintLabel("K", isApplePlatform(navigator.platform)));
  }, []);

  useEffect(() => {
    if (typeof window.requestIdleCallback !== "function") {
      const timer = window.setTimeout(() => warmGlobalSearch(), 1);
      return () => window.clearTimeout(timer);
    }
    const handle = window.requestIdleCallback(() => warmGlobalSearch());
    return () => window.cancelIdleCallback(handle);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ",") {
        e.preventDefault();
        setSettingsOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        // Toggles, so a second press closes. Spec 3.7.
        toggleGlobalSearch();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const openSettings = () => {
    setSettingsOpen(true);
  };

  /**
   * Logout must be a real browser navigation, not a React Router client-side
   * transition. `/api/auth/logout` redirects to `/login`; if that redirect is
   * followed client-side, root never unmounts, so headless drivers (Priority,
   * dataroom ingest) never tear down their in-flight polls and a response
   * that lands after this point can repopulate a module store with the
   * outgoing session's data for the next person on this machine.
   *
   * A hidden native `<form>` submitted via the DOM's own `.submit()` (not
   * `useFetcher`/`useSubmit`) still POSTs to the same action - so
   * `logoutSession` and `destroySession` still run server-side - but the
   * browser performs the request and follows the redirect itself, unmounting
   * root exactly like typing a URL in the address bar would.
   *
   * `clearIngest()`/`clearPriority()` stay as belt-and-braces: they no longer
   * need to close the race by themselves, since root tearing down is what
   * actually stops the in-flight request from mattering.
   */
  const handleLogout = () => {
    clearIngest();
    clearPriority();
    setIsLoggingOut(true);
    logoutFormRef.current?.submit();
  };

  const avatarSources = resolveUserAvatarSources(user, avatarCacheKey);

  const translatedBellLabel = priorityCount === 0
    ? t("sidebar.priorityNone")
    : priorityCount === 1
      ? t("sidebar.priority1")
      : t("sidebar.priorityN", { count: priorityCount });

  const priorityBell = (
    <Popover open={priority.open} onOpenChange={(open) => (open ? openPriority() : closePriority())}>
      <Tooltip label={t("sidebar.priority")} side="right" delayDuration={0} disabled={!sidebarCollapsed}>
        <PopoverTrigger asChild>
          <Button
            variant="secondary"
            size="icon"
            aria-label={translatedBellLabel}
            className="relative size-8 hover:bg-[var(--bg-elevated)] active:bg-[var(--bg-elevated)]"
          >
            <Lucide.Bell
              className={cn(
                "size-[17px]",
                priorityCount > 0 ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]",
              )}
              size={17}
              strokeWidth={SIDEBAR_ICON_STROKE}
              absoluteStrokeWidth
              aria-hidden
            />
            {priorityCount > 0 ? (
              <Badge
                variant="danger"
                size="sm"
                aria-hidden
                className="absolute -right-[2px] -top-[2px] min-w-[16px] justify-center px-[4px] py-0 text-caption leading-[16px]"
              >
                {priorityCount > 9 ? "9+" : String(priorityCount)}
              </Badge>
            ) : null}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent
        side={sidebarCollapsed ? "right" : "bottom"}
        align="start"
        className="flex max-h-[min(70vh,560px)] w-[340px] flex-col overflow-hidden p-[4px]"
      >
        <PrioritySidebar />
      </PopoverContent>
    </Popover>
  );

  return (
    <aside
      className={`relative flex shrink-0 flex-col self-stretch rounded-[12px] border border-solid border-border-subtle bg-[var(--bg-secondary)] p-px shadow-bevel-strong`}
      style={{ width: sidebarCollapsed ? SIDEBAR_COLLAPSED_WIDTH_PX : width }}
      aria-expanded={!sidebarCollapsed}
    >
      {/* Mounted in both states: one drag collapses the sidebar below 200px and
          expands it again on the way back out, which needs the same element (and
          its pointer capture) on either side of the switch. The saved width is
          untouched by a collapse, so expanding restores it. */}
      <ResizeHandle
        edge="right"
        width={width}
        min={SIDEBAR_MIN_WIDTH_PX}
        max={SIDEBAR_MAX_WIDTH_PX}
        label={t("sidebar.resize", "Resize sidebar")}
        tooltip={
          sidebarCollapsed
            ? t("sidebar.dragToExpand", "Drag to expand. Double-click to reset.")
            : t("sidebar.dragToResize", "Drag to resize or collapse. Double-click to reset.")
        }
        onResize={setDragWidth}
        onResizeEnd={(next) => {
          if (next != null) saveWidth(next);
          setDragWidth(null);
        }}
        onDoubleClick={() => {
          if (sidebarCollapsed) onToggleCollapsed();
          saveWidth(SIDEBAR_DEFAULT_WIDTH_PX);
        }}
        collapse={{
          collapsed: sidebarCollapsed,
          width: SIDEBAR_COLLAPSED_WIDTH_PX,
          // The handle reports each crossing once, so a toggle is always the change it asked for.
          onChange: () => onToggleCollapsed(),
        }}
        // Straddles the edge so the 2px rule lands in the 4px gutter beside the sidebar, not on its content.
        className="-right-1"
      />
      <div
        className={`flex h-[46.5px] w-full shrink-0 items-center rounded-tl-[12px] rounded-tr-[12px] border-b border-solid border-border-subtle bg-[var(--bg-secondary)] px-[4px] ${sidebarCollapsed ? "justify-center" : "justify-between"}`}
      >
        {!sidebarCollapsed && (
          <div className="flex size-[36px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] px-[4px] py-[8px]">
            <LogomarkEchoStatic height="100%" aria-label="Echo" />
          </div>
        )}
        {/* Bell and collapse toggle travel together on the trailing edge. When
            collapsed the header keeps only the toggle and the bell moves into
            the icon column below, since the header has no room for both. */}
        <div className="flex shrink-0 items-center gap-[2px]">
          {!sidebarCollapsed && priorityBell}
          <Tooltip label={t("sidebar.expandSidebar")} side="right" delayDuration={0} disabled={!sidebarCollapsed}>
            <Button
              variant="secondary"
              size="icon"
              onClick={onToggleCollapsed}
              aria-label={sidebarCollapsed ? t("sidebar.expandSidebar") : t("sidebar.collapseSidebar")}
              className="size-8"
            >
              {sidebarCollapsed ? (
                <Lucide.PanelLeft className="size-[17px]" size={17} strokeWidth={SIDEBAR_ICON_STROKE} absoluteStrokeWidth aria-hidden />
              ) : (
                <Lucide.PanelRight className="size-[17px]" size={17} strokeWidth={SIDEBAR_ICON_STROKE} absoluteStrokeWidth aria-hidden />
              )}
            </Button>
          </Tooltip>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-[8px] overflow-hidden px-[4px] py-[8px]">
        <SidebarPrimaryNav
          sidebarCollapsed={sidebarCollapsed}
          searchOpen={search.open}
          onOpenSearch={() => toggleGlobalSearch()}
          shortcutHint={shortcutHint}
        />
        {sidebarCollapsed && <div className="mt-[4px]">{priorityBell}</div>}
        {!sidebarCollapsed && children != null ? (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{children}</div>
        ) : null}
      </div>

      {!sidebarCollapsed && (
        <div className="relative shrink-0 rounded-bl-[12px] rounded-br-[12px] border-t border-solid border-border-subtle bg-[var(--bg-secondary)] px-[4px] py-[8px] shadow-bevel-strong">
          <UserMenu
            name={[user.firstName, user.lastName].filter(Boolean).join(" ") || user.email || t("sidebar.signedIn")}
            plan={orgName ?? undefined}
            email={user.email}
            avatar={<UserAvatar user={user} sources={avatarSources} size={32} />}
            items={[
              {
                icon: <Lucide.Settings strokeWidth={2} />,
                label: t("sidebar.settings"),
                shortcut: "⌘,",
                onSelect: openSettings,
              },
              {
                icon: <Lucide.HelpCircle strokeWidth={2} />,
                label: t("sidebar.getHelp"),
                onSelect: () => {},
              },
              {
                icon: <Lucide.LogOut strokeWidth={2} />,
                label: isLoggingOut ? t("sidebar.loggingOut") : t("sidebar.logOut"),
                onSelect: handleLogout,
                separatorBefore: true,
              },
            ]}
          />
        </div>
      )}
      <SettingsModal
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
          loadOrgName();
          onSettingsClose?.();
        }}
        user={user}
        avatarVersion={avatarCacheKey}
        onAvatarUpdated={() => setAvatarCacheKey((key) => key + 1)}
      />
      <GlobalSearchModal open={search.open} initialFacet={search.facet} onClose={closeGlobalSearch} />
      {/* Hidden native form for logout: `.submit()` performs a real browser
          POST + redirect-follow, not a React Router client-side transition.
          See `handleLogout` for why that matters. Not a React Router `<Form>`
          - that would be intercepted client-side, defeating the point. */}
      <form ref={logoutFormRef} method="post" action="/api/auth/logout" hidden />
    </aside>
  );
}
