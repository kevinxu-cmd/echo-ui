/**
 * The palette's My Agents list behind `workflow-agent-panel-menu`: one row per
 * agent with its published versions folded under it, a kebab and a right-click
 * that open the same menu, a Hidden section at the end, and Delete through the
 * Agent Library's own delete. Design: variant A of the My Agents panel mocks.
 *
 * The sidebar owns search, drag and the add callbacks; this file owns what a
 * row looks like and what its menu does.
 */

import { useEffect, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { useFetcher } from "react-router";
import { useTranslation } from "react-i18next";
import { ChevronDown, EllipsisVertical, Eye, EyeOff, History, Pencil, Plus, Trash2, type LucideIcon } from "lucide-react";

import { ContextMenu, type ContextMenuPoint } from "~/components/ui/molecules/context-menu";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "~/components/ui/molecules/menu";
import { Callout } from "~/components/ui/molecules/callout";
import { ConfirmDialog } from "~/components/ui/organisms/confirm-dialog";
import { toast } from "~/components/ui/organisms/toaster";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { HoverCard } from "~/components/ui/molecules/hover-card";
import { AgentCard } from "~/components/agent/agent-card";
import { runsCountLabel } from "~/components/chat/agent-selector-logic";
import { ProviderIcon } from "~/components/icons/provider-icon";
import { useTimeZone } from "~/hooks/use-time-zone";
import { canvasNodesUsing, type AgentFamily, type PaletteDragPayload } from "~/components/workflow/palette-model";
import type { AgentPickerOption } from "~/components/workflow/canvas-model";
import { agentEditHref } from "~/utils/run-edit-links";
import { formatDateTime, formatShortDate } from "~/utils/format";
import { cn } from "~/utils/cn";

/** Agent option the canvas already resolved for its inspector picker (icon + copy). */
export type PaletteAgentOption = {
  id?: string;
  label: string;
  description?: string;
  Icon: LucideIcon;
  /** Agent icon hex color (agent-setting icon picker) — inline-styled over the default stroke class. */
  iconColor?: string;
  /** Prefills node `promptOverride` when dropping a template / library agent. */
  systemPrompt?: string;
} & Pick<AgentPickerOption, "sourceDraftId" | "publishedAt" | "ownedByUser" | "versionTitle" | "card">;

export type PaletteItem = {
  key: string;
  label: string;
  /** Lucide icon for Nodes / My Agents. Tool templates use `providerIconSlug` instead. */
  Icon?: LucideIcon;
  /** Brand provider slug — renders `ProviderIcon` (tool-agent templates). */
  providerIconSlug?: string;
  iconColor?: string;
  payload: PaletteDragPayload;
  description?: string;
  /** Tooltip (`title`) — integrations get description + tool count. */
  title?: string;
  /** Extra search terms the row does not print (see `filterPaletteItems`). */
  keywords?: readonly string[];
  bundle?: boolean;
  disabled?: boolean;
  disabledReason?: string;
};

export const PALETTE_ITEM_CLASS =
  "flex w-full items-center gap-2 rounded-[10px] border border-solid border-transparent px-1.5 py-1.5 text-left transition-colors touch-none select-none hover:border-[var(--color-border-subtle)] hover:bg-[var(--bg-tertiary)]/40 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]";

export const PALETTE_HINT_CLASS = "px-1.5 text-small font-medium leading-[1.35] text-[var(--text-disabled)]";

export function PaletteItemIcon({ item, size }: { item: PaletteItem; size: number }) {
  if (item.providerIconSlug) return <ProviderIcon slug={item.providerIconSlug} size={size} className="shrink-0" />;
  if (!item.Icon) return null;
  const Icon = item.Icon;
  return (
    <Icon
      className="size-4 shrink-0 text-[var(--text-secondary)]"
      style={item.iconColor ? { color: item.iconColor } : undefined}
      strokeWidth={2}
      aria-hidden
    />
  );
}

export function PaletteIconTile({ item }: { item: PaletteItem }) {
  return (
    <span className="flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-secondary)] shadow-elevation-0">
      <PaletteItemIcon item={item} size={16} />
    </span>
  );
}

function RowText({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate text-small font-medium leading-[1.35] text-[var(--text-primary)]">{title}</span>
      {subtitle ? (
        <span className="truncate text-small font-medium leading-[1.25] text-[var(--text-muted)]">{subtitle}</span>
      ) : null}
    </span>
  );
}

export function VersionBadge({ className, children }: { className?: string; children: string }) {
  return (
    <span
      className={cn(
        "rounded-[6px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-tertiary)] px-1.5 py-px text-caption font-medium leading-[14px] tabular-nums text-[var(--text-muted)]",
        className,
      )}
    >
      {children}
    </span>
  );
}

function Chip({ tone, children }: { tone: "newest" | "canvas"; children: string }) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-[6px] px-1.5 py-px text-caption font-medium leading-[14px]",
        // The same text-on-tint inks as Callout: the raw accents miss 4.5:1 on their tints.
        tone === "newest"
          ? "bg-[var(--accent-green-tint)] text-[var(--accent-dark-green)]"
          : "bg-[var(--accent-blue-tint)] text-[color:color-mix(in_srgb,var(--accent-blue)_80%,var(--text-primary))]",
      )}
    >
      {children}
    </span>
  );
}

/** The keyboard's own way to ask for a context menu: the Menu key, or Shift+F10. */
function isContextMenuKey(event: KeyboardEvent) {
  return event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey);
}

// shortcut: Hide lives in this browser only, until the backend stores a per-user preference (BE ask).
const HIDDEN_STORAGE_KEY = "echo.workflow-palette.hidden-agents";

/** Agent family keys the viewer hid from the palette. Read after mount, so the server render never differs. */
export function useHiddenPaletteAgents() {
  const [hidden, setHidden] = useState<readonly string[]>([]);
  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(window.localStorage.getItem(HIDDEN_STORAGE_KEY) ?? "[]");
      if (Array.isArray(parsed)) setHidden(parsed.filter((key): key is string => typeof key === "string"));
    } catch {
      // Blocked or corrupt storage: nothing is hidden.
    }
  }, []);
  const update = (next: readonly string[]) => {
    setHidden(next);
    try {
      window.localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Blocked storage: the change lasts until reload.
    }
  };
  return {
    hidden,
    hide: (key: string) => update(hidden.includes(key) ? hidden : [...hidden, key]),
    unhide: (key: string) => update(hidden.filter((k) => k !== key)),
  };
}

type FamilyMatch = { family: AgentFamily<PaletteAgentOption>; olderOnly: boolean };

/** Which menu is open: the kebab's, or a right-click's at a point, for the agent row or one version. */
type OpenMenu = { familyKey: string; versionId?: string; point?: ContextMenuPoint };

type DeleteTarget = { family: AgentFamily<PaletteAgentOption>; version?: PaletteAgentOption };

type DeleteResult = { ok: boolean; intent: "deleteAgents"; deleted: string[]; failed: number };

export function MyAgentsList({
  matches,
  hiddenMatches,
  searching,
  canvasAgentIds,
  toItem,
  onItemPointerDown,
  onItemClick,
  onAdd,
  onHide,
  onUnhide,
}: {
  /** Families to list, already filtered by the search, hidden ones excluded. */
  matches: FamilyMatch[];
  /** Hidden families that match the search, for the Hidden section. */
  hiddenMatches: FamilyMatch[];
  searching: boolean;
  /** `agentId` of every agent node on the canvas: marks versions On canvas and warns before Delete. */
  canvasAgentIds: readonly (string | undefined)[];
  toItem: (agent: PaletteAgentOption) => PaletteItem;
  onItemPointerDown: (event: PointerEvent<HTMLButtonElement>, item: PaletteItem) => void;
  onItemClick: (item: PaletteItem) => void;
  /** Menu "Add to canvas": straight to the visible centre, as a click does. */
  onAdd: (payload: PaletteDragPayload) => void;
  onHide: (familyKey: string) => void;
  onUnhide: (familyKey: string) => void;
}) {
  const { t } = useTranslation("common");
  const timeZone = useTimeZone();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [openMenu, setOpenMenu] = useState<OpenMenu | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleteAll, setDeleteAll] = useState(true);
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const [deleting, setDeleting] = useState<{ ids: ReadonlySet<string>; name: string } | null>(null);
  /** The family whose hover card is open; a press on its row closes it so a drag never carries it along. */
  const [cardKey, setCardKey] = useState<string | null>(null);
  const fetcher = useFetcher<DeleteResult>();

  // Revalidation has run by the time the fetcher is idle again, so the loader's
  // list no longer carries what was deleted and the optimistic filter can go.
  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data || fetcher.data.intent !== "deleteAgents") return;
    const { failed } = fetcher.data;
    if (failed > 0) toast.error(t("workflow.palette.deleteFailed", { count: failed }));
    else if (deleting) toast.success(t("workflow.palette.deleted", "Deleted {{name}}", { name: deleting.name }));
    setDeleting(null);
    // Runs once per finished submit: `deleting` is read, not watched.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetcher.state, fetcher.data, t]);

  const isOpen = (key: string, olderOnly: boolean) => expanded.has(key) || (searching && olderOnly);
  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  /** The source draft version's title ("v3"), or the publish time when it is unknown. */
  const versionName = (version: PaletteAgentOption) =>
    version.versionTitle ?? (version.publishedAt ? formatDateTime(version.publishedAt, timeZone) : "");

  const openPointMenu = (familyKey: string, versionId: string | undefined, point: ContextMenuPoint) => {
    setCardKey(null);
    setOpenMenu({ familyKey, versionId, point });
  };
  const onRowContextMenu = (familyKey: string, versionId?: string) => (event: MouseEvent) => {
    event.preventDefault();
    openPointMenu(familyKey, versionId, { x: event.clientX, y: event.clientY });
  };
  const onRowKeyDown = (familyKey: string, versionId?: string) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!isContextMenuKey(event)) return;
    event.preventDefault();
    const rect = event.currentTarget.getBoundingClientRect();
    openPointMenu(familyKey, versionId, { x: rect.left + 12, y: rect.bottom });
  };

  const startDelete = (family: AgentFamily<PaletteAgentOption>, version?: PaletteAgentOption) => {
    setOpenMenu(null);
    setDeleteAll(!version);
    setDeleteTarget({ family, version });
  };

  const menuItems = (family: AgentFamily<PaletteAgentOption>, version?: PaletteAgentOption) => {
    const target = version ?? family.versions[0];
    const multi = family.versions.length > 1;
    const open = expanded.has(family.key);
    const canDelete = family.versions.every((v) => v.ownedByUser && v.id);
    return (
      <>
        <MenuItem icon={<Plus aria-hidden />} shortcut="↵" onSelect={() => onAdd(toItem(target).payload)}>
          {t("workflow.palette.menuAdd", "Add to canvas")}
        </MenuItem>
        {multi && !version ? (
          <MenuItem icon={<History aria-hidden />} onSelect={() => toggle(family.key)}>
            {open
              ? t("workflow.palette.menuHideVersions", "Hide versions")
              : t("workflow.palette.menuShowVersions", { count: family.versions.length })}
          </MenuItem>
        ) : null}
        {target.id ? (
          <MenuItem icon={<Pencil aria-hidden />} asChild>
            {/* A new tab keeps the canvas and its unsaved edits. */}
            <a href={agentEditHref(target.id)} target="_blank" rel="noreferrer">
              {t("workflow.palette.menuEdit", "Edit agent")}
            </a>
          </MenuItem>
        ) : null}
        {!version ? (
          <MenuItem icon={<EyeOff aria-hidden />} onSelect={() => onHide(family.key)}>
            {t("workflow.palette.menuHide", "Hide from panel")}
          </MenuItem>
        ) : null}
        {canDelete ? (
          <MenuItem destructive icon={<Trash2 aria-hidden />} onSelect={() => startDelete(family, version)}>
            {t("workflow.palette.menuDelete", "Delete…")}
          </MenuItem>
        ) : null}
      </>
    );
  };

  const pointMenu = (() => {
    if (!openMenu?.point) return null;
    const family = matches.find((m) => m.family.key === openMenu.familyKey)?.family;
    if (!family) return null;
    const version = openMenu.versionId ? family.versions.find((v) => v.id === openMenu.versionId) : undefined;
    return (
      <ContextMenu
        key={`${openMenu.point.x},${openMenu.point.y}`}
        point={openMenu.point}
        onClose={() => setOpenMenu(null)}
        label={t("workflow.palette.moreActionsFor", "More actions for {{label}}", {
          label: version ? `${version.label} ${versionName(version)}` : family.versions[0].label,
        })}
      >
        {menuItems(family, version)}
      </ContextMenu>
    );
  })();

  const renderVersion = (family: AgentFamily<PaletteAgentOption>, version: PaletteAgentOption) => {
    const item = toItem(version);
    const number = versionName(version);
    const newest = version === family.versions[0];
    const onCanvas = canvasNodesUsing([version.id], canvasAgentIds) > 0;
    return (
      <button
        key={item.key}
        type="button"
        aria-label={t("workflow.palette.addVersionToCanvas", "Add {{label}} {{version}} to the canvas", {
          label: version.label,
          version: number,
        })}
        onPointerDown={(e) => onItemPointerDown(e, item)}
        onClick={() => onItemClick(item)}
        onContextMenu={onRowContextMenu(family.key, version.id)}
        onKeyDown={onRowKeyDown(family.key, version.id)}
        className={cn(PALETTE_ITEM_CLASS, "cursor-grab flex-col items-stretch gap-0 py-1")}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="text-small font-semibold leading-[1.35] tabular-nums text-[var(--text-primary)]">{number}</span>
          {version.label !== family.versions[0].label ? (
            <span className="min-w-0 truncate text-small font-medium leading-[1.35] text-[var(--text-secondary)]">
              {version.label}
            </span>
          ) : null}
          <span className="flex-1" />
          {newest ? <Chip tone="newest">{t("workflow.palette.newest", "Newest")}</Chip> : null}
          {onCanvas ? <Chip tone="canvas">{t("workflow.palette.onCanvas", "On canvas")}</Chip> : null}
        </span>
        {/* Without a version title the time already leads the row. */}
        {version.publishedAt && version.versionTitle ? (
          <span className="truncate text-small font-medium leading-[1.25] tabular-nums text-[var(--text-muted)]">
            {formatDateTime(version.publishedAt, timeZone)}
          </span>
        ) : null}
      </button>
    );
  };

  const renderFamily = ({ family, olderOnly }: FamilyMatch) => {
    const current = family.versions[0];
    const item = toItem(current);
    const multi = family.versions.length > 1;
    const open = multi && isOpen(family.key, olderOnly);
    const kebabOpen = openMenu?.familyKey === family.key && !openMenu.point;
    const versionsId = `palette-versions-${family.key}`;
    const row = (
      <button
        type="button"
        aria-label={t("workflow.palette.addItemToCanvas", "Add {{label}} to the canvas", { label: item.label })}
        onPointerDown={(e) => {
          setCardKey(null);
          onItemPointerDown(e, item);
        }}
        onClick={() => onItemClick(item)}
        onKeyDown={onRowKeyDown(family.key)}
        className="flex min-w-0 flex-1 cursor-grab touch-none select-none items-center gap-2 rounded-[10px] py-1.5 pl-1.5 text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <PaletteIconTile item={item} />
        <RowText title={item.label} subtitle={item.description} />
      </button>
    );
    // The Agent Library's own card on hover, beside the whole row; the plain tooltip when the library has no copy.
    const card = current.card;
    const rowBox = (
      <div
        className="group/agent relative flex items-center rounded-[10px] border border-solid border-transparent transition-colors hover:border-[var(--color-border-subtle)] hover:bg-[var(--bg-tertiary)]/40"
        onContextMenu={onRowContextMenu(family.key)}
      >
        {/* On hover the icon tile turns into the disclosure chevron; keyboard focus on it shows it too. */}
        {multi ? (
          <button
            type="button"
            onClick={() => toggle(family.key)}
            aria-expanded={open}
            aria-controls={open ? versionsId : undefined}
            aria-label={
              open
                ? t("workflow.palette.hideVersionsOf", "Hide versions of {{label}}", { label: item.label })
                : t("workflow.palette.showVersionsOf", { count: family.versions.length, label: item.label })
            }
            className={cn(
              "absolute left-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-[8px] bg-[var(--bg-secondary)] shadow-elevation-0 text-[var(--text-secondary)] transition-[opacity,background-color] hover:bg-[var(--bg-tertiary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
              "opacity-0 group-hover/agent:opacity-100 focus-visible:opacity-100",
            )}
          >
            <ChevronDown
              aria-hidden
              strokeWidth={2}
              className={cn("size-4 transition-transform duration-base ease-out", !open && "-rotate-90")}
            />
          </button>
        ) : null}
        {card ? row : <Tooltip label={item.title}>{row}</Tooltip>}
        {/* On hover the kebab takes the version badge's place, at the row's right edge. */}
        <span className="relative mr-1.5 flex shrink-0 items-center">
          {multi && current.versionTitle ? (
            <VersionBadge
              className={cn(
                "group-hover/agent:invisible group-has-[:focus-visible]/agent:invisible [@media(hover:none)]:invisible",
                kebabOpen && "invisible",
              )}
            >
              {current.versionTitle}
            </VersionBadge>
          ) : null}
          <Menu
            open={kebabOpen}
            onOpenChange={(next) => {
              setCardKey(null);
              setOpenMenu(next ? { familyKey: family.key } : null);
            }}
          >
            <MenuTrigger asChild>
              <button
                type="button"
                aria-label={t("workflow.palette.moreActionsFor", "More actions for {{label}}", { label: item.label })}
                className={cn(
                  "absolute right-0 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-[7px] bg-[var(--bg-primary)] text-[var(--text-secondary)] shadow-[0_0_0_1px_var(--color-border-subtle)] transition-opacity",
                  "opacity-0 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]",
                  "group-hover/agent:opacity-100 group-has-[:focus-visible]/agent:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100",
                )}
              >
                <EllipsisVertical className="size-3.5" strokeWidth={2} aria-hidden />
              </button>
            </MenuTrigger>
            <MenuContent align="end" className="w-[206px]">
              {menuItems(family)}
            </MenuContent>
          </Menu>
        </span>
      </div>
    );
    return (
      <div key={family.key} className="flex flex-col gap-0.5">
        {card ? (
          <HoverCard
            open={cardKey === family.key}
            // A card must never sit over an open menu: it would take the menu's Escape. A delay
            // that runs out behind a menu is dropped, or the card would pop up once the menu closes.
            onOpenChange={(next) => setCardKey(next && !openMenu ? family.key : null)}
            side="right"
            align="start"
            sideOffset={14}
            openDelay={450}
            // The card brings its own edge, fill and padding.
            className="w-[248px] border-0 bg-transparent p-0 shadow-none"
            content={
              <AgentCard
                id={current.id}
                className="shadow-elevation-2"
                iconName={card.iconName}
                color={card.color}
                name={current.label}
                blurb={card.blurb}
                blurbLines={2}
                tags={card.tags}
                connectorProviders={card.connectorProviders}
                showToolMark={card.showToolMark}
                publisher={current.ownedByUser ? t("common.you", "you") : (card.publishedByName ?? "")}
                publishedOn={current.publishedAt ? formatShortDate(current.publishedAt, timeZone) : null}
                runs={runsCountLabel(card.usage, t)}
                nameBadge={current.versionTitle ? <VersionBadge>{current.versionTitle}</VersionBadge> : null}
              />
            }
          >
            {rowBox}
          </HoverCard>
        ) : (
          rowBox
        )}
        {open ? (
          <div
            id={versionsId}
            role="group"
            aria-label={t("workflow.palette.versionsOf", "Versions of {{label}}", { label: item.label })}
            // ml-5 + pl-4 + the row's border and px-1.5 put "vN" on the agent title's left edge (43px).
            className="relative mb-1 ml-5 flex flex-col gap-px pl-4 before:absolute before:bottom-3 before:left-0 before:top-1 before:w-px before:bg-[var(--color-border-subtle)]"
          >
            {family.versions.map((version) => renderVersion(family, version))}
          </div>
        ) : null}
      </div>
    );
  };

  // Optimistic: a family leaves the list once any of its versions is being deleted, and the
  // loader's next list decides whether it comes back (a partial delete leaves the rest).
  const isDeleting = (m: FamilyMatch) => m.family.versions.some((v) => v.id && deleting?.ids.has(v.id));
  const visible = matches.filter((m) => !isDeleting(m));
  const hiddenVisible = hiddenMatches.filter((m) => !isDeleting(m));
  const showHidden = hiddenOpen || searching;

  return (
    <>
      {visible.length === 0 && hiddenVisible.length === 0 ? (
        <p className={PALETTE_HINT_CLASS}>{t("workflow.palette.noAgentsYet", "No agents in your library yet.")}</p>
      ) : null}
      {visible.map(renderFamily)}

      {hiddenVisible.length > 0 ? (
        <div className="mt-1 flex flex-col gap-0.5 border-t border-solid border-[var(--color-border-subtle)] pt-1">
          <button
            type="button"
            disabled={searching}
            onClick={() => setHiddenOpen((o) => !o)}
            aria-expanded={showHidden}
            className="flex h-7 w-full items-center gap-2 rounded-[8px] px-1.5 text-left text-small font-medium text-[var(--text-muted)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            <EyeOff className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
            <span>{t("workflow.palette.hidden", "Hidden")}</span>
            <span className="rounded-[6px] border border-solid border-[var(--color-border-subtle)] bg-[var(--bg-tertiary)] px-1.5 py-px text-caption font-medium leading-[14px] tabular-nums">
              {hiddenVisible.length}
            </span>
            <span className="flex-1" />
            <ChevronDown
              aria-hidden
              strokeWidth={2}
              className={cn("size-4 shrink-0 transition-transform duration-base ease-out", !showHidden && "-rotate-90")}
            />
          </button>
          {showHidden
            ? hiddenVisible.map(({ family }) => {
                const item = toItem(family.versions[0]);
                return (
                  <div key={family.key} className="flex items-center gap-2 rounded-[10px] px-1.5 py-1.5">
                    <span className="flex min-w-0 flex-1 items-center gap-2 opacity-55">
                      <PaletteIconTile item={item} />
                      <RowText title={item.label} subtitle={item.description} />
                    </span>
                    <Tooltip label={t("workflow.palette.unhide", "Unhide")}>
                      <button
                        type="button"
                        onClick={() => onUnhide(family.key)}
                        aria-label={t("workflow.palette.unhideNamed", "Unhide {{label}}", { label: item.label })}
                        className="flex size-6 shrink-0 items-center justify-center rounded-[7px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-tertiary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                      >
                        <Eye className="size-3.5" strokeWidth={2} aria-hidden />
                      </button>
                    </Tooltip>
                  </div>
                );
              })
            : null}
        </div>
      ) : null}

      {pointMenu}

      {deleteTarget ? (
        <AgentDeleteDialog
          target={deleteTarget}
          deleteAll={deleteAll}
          onDeleteAllChange={setDeleteAll}
          canvasAgentIds={canvasAgentIds}
          versionName={versionName}
          timeZone={timeZone}
          onClose={() => setDeleteTarget(null)}
          onConfirm={(ids) => {
            setDeleting({ ids: new Set(ids), name: deleteTarget.family.versions[0].label });
            const form = new FormData();
            form.set("intent", "deleteAgents");
            for (const id of ids) form.append("agentId", id);
            void fetcher.submit(form, { method: "post" });
            setDeleteTarget(null);
          }}
        />
      ) : null}
    </>
  );
}

function AgentDeleteDialog({
  target,
  deleteAll,
  onDeleteAllChange,
  canvasAgentIds,
  versionName,
  timeZone,
  onClose,
  onConfirm,
}: {
  target: DeleteTarget;
  deleteAll: boolean;
  onDeleteAllChange: (all: boolean) => void;
  canvasAgentIds: readonly (string | undefined)[];
  versionName: (version: PaletteAgentOption) => string;
  timeZone: string;
  onClose: () => void;
  onConfirm: (agentIds: string[]) => void;
}) {
  const { t } = useTranslation("common");
  const { family, version } = target;
  const count = family.versions.length;
  const name = family.versions[0].label;
  // Only a version row offers the choice; the agent row always deletes every version.
  const all = !version || deleteAll;
  const doomed = all ? family.versions : [version];
  const ids = doomed.flatMap((v) => (v.id ? [v.id] : []));
  const nodes = canvasNodesUsing(ids, canvasAgentIds);
  const number = version ? versionName(version) : "";

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      tone="destructive"
      icon={Trash2}
      title={t("workflow.palette.deleteTitle", "Delete {{name}}?", { name })}
      description={
        version
          ? undefined
          : count > 1
            ? t("workflow.palette.deleteAllDesc", { count })
            : family.versions[0].sourceDraftId
              ? t("workflow.palette.deleteOneDesc", "This deletes the published agent. The draft stays in the Agent Library.")
              : t("workflow.palette.deleteOneNoDraftDesc", "This deletes the published agent from the Agent Library.")
      }
      confirmLabel={
        all
          ? count > 1
            ? t("workflow.palette.deleteVersionsConfirm", { count })
            : t("workflow.palette.deleteConfirm", "Delete")
          : t("workflow.palette.deleteVersionConfirm", "Delete {{version}}", { version: number })
      }
      onConfirm={() => onConfirm(ids)}
    >
      {version ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="sr-only">{t("workflow.palette.deleteWhat", "What to delete")}</legend>
          <label className="flex cursor-pointer items-center gap-2 text-body text-[var(--text-primary)]">
            <input type="radio" className="size-4 shrink-0 accent-[var(--text-primary)]" name="palette-delete-scope" checked={!deleteAll} onChange={() => onDeleteAllChange(false)} />
            {version.publishedAt && version.versionTitle
              ? t("workflow.palette.deleteOnlyVersionAt", "Only {{version}} ({{date}})", {
                  version: number,
                  date: formatDateTime(version.publishedAt, timeZone),
                })
              : t("workflow.palette.deleteOnlyVersion", "Only {{version}}", { version: number })}
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-body text-[var(--text-primary)]">
            <input type="radio" className="size-4 shrink-0 accent-[var(--text-primary)]" name="palette-delete-scope" checked={deleteAll} onChange={() => onDeleteAllChange(true)} />
            {t("workflow.palette.deleteAllVersions", { count })}
          </label>
        </fieldset>
      ) : null}
      {nodes > 0 ? (
        <Callout tone="warning" variant="box" size="sm">
          {t("workflow.palette.deleteInUse", { count: nodes })}
        </Callout>
      ) : null}
    </ConfirmDialog>
  );
}
