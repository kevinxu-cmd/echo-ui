import { useCallback, useState, useSyncExternalStore } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import { KIND_PRESENTATION, StatusDot } from "~/components/priority/priority-presentation";
import { HoverCard } from "~/components/ui/molecules/hover-card";
import { SidebarRecentItem } from "~/components/ui/molecules/sidebar-recent-item";
import { compactAge } from "~/components/workflow/workflow-card-logic";
import { useScrollFade } from "~/lib/use-scroll-fade";
import {
  closePriority,
  getPrioritySnapshot,
  getPriorityServerSnapshot,
  subscribePriority,
} from "~/lib/priority-store";
import type { PriorityGroup, PriorityItem } from "~/lib/priority-types";
import { SIDEBAR_ICON_STROKE } from "~/lib/sidebar-constants";

/** Rows shown before "Show more". Matches the reference screenshot. */
const GROUP_PREVIEW_COUNT = 5;

const STORAGE_KEY = "echo.priority.groups";

const GROUP_PRESENTATION: Record<PriorityGroup, { i18nKey: string; fallback: string; Icon: Lucide.LucideIcon }> = {
  workflow: { i18nKey: "nav.workflow", fallback: "Workflow", Icon: Lucide.Workflow },
  chats: { i18nKey: "nav.chats", fallback: "Chats", Icon: Lucide.MessagesSquare },
  documents: { i18nKey: "nav.dataroom", fallback: "Dataroom", Icon: Lucide.FolderOpen },
};

type OpenGroups = Record<PriorityGroup, boolean>;

const DEFAULT_OPEN: OpenGroups = { workflow: true, chats: true, documents: true };

function readOpenGroups(): OpenGroups {
  if (typeof window === "undefined") return DEFAULT_OPEN;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_OPEN;
    const parsed = JSON.parse(raw) as Partial<OpenGroups>;
    return {
      workflow: parsed.workflow ?? true,
      chats: parsed.chats ?? true,
      documents: parsed.documents ?? true,
    };
  } catch {
    // Private mode, quota, or a stale value from an older shape. Defaults are fine.
    return DEFAULT_OPEN;
  }
}

function writeOpenGroups(next: OpenGroups): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Persisting the preference is best-effort; never break the panel over it.
  }
}

export function PrioritySidebar() {
  const { t } = useTranslation();
  const snapshot = useSyncExternalStore(
    subscribePriority,
    getPrioritySnapshot,
    getPriorityServerSnapshot,
  );
  const [openGroups, setOpenGroups] = useState<OpenGroups>(readOpenGroups);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const scrollFade = useScrollFade<HTMLDivElement>();

  const toggleGroup = useCallback((group: PriorityGroup) => {
    setOpenGroups((current) => {
      const next = { ...current, [group]: !current[group] };
      writeOpenGroups(next);
      return next;
    });
  }, []);

  const groups: PriorityGroup[] = ["workflow", "chats", "documents"];

  return (
    <>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-[4px] overflow-hidden">
        <div className="flex h-[40px] w-full shrink-0 items-center gap-[8px] px-[8px]">
          <Lucide.Bell
            className="size-4 shrink-0 text-[var(--text-secondary)]"
            size={16}
            strokeWidth={SIDEBAR_ICON_STROKE}
            absoluteStrokeWidth
            aria-hidden
          />
          <span className="truncate text-small leading-[16px] tracking-body text-[var(--text-secondary)]">
            {t("sidebar.priority")}
          </span>
        </div>

        <div
          ref={scrollFade.ref}
          style={scrollFade.style}
          className="flex min-h-0 flex-1 flex-col gap-[4px] overflow-y-auto pb-[8px]"
        >
          {snapshot.items.length === 0 ? (
            <div className="flex flex-col items-center gap-[8px] px-[8px] py-[24px] text-center">
              <Lucide.CheckCircle2
                className="size-5 text-[var(--text-muted)]"
                size={20}
                strokeWidth={SIDEBAR_ICON_STROKE}
                absoluteStrokeWidth
                aria-hidden
              />
              <p className="text-small text-[var(--text-secondary)]">{t("priority.nothingNeedsAttention")}</p>
            </div>
          ) : (
            groups.map((group) => {
              const items = snapshot.items.filter((item) => item.group === group);
              if (items.length === 0) return null;
              const { i18nKey, fallback, Icon } = GROUP_PRESENTATION[group];
              const label = t(i18nKey, fallback);
              const isOpen = openGroups[group];
              const showAll = expanded[group] ?? false;
              const visible = showAll ? items : items.slice(0, GROUP_PREVIEW_COUNT);

              return (
                <div key={group} className="flex w-full shrink-0 flex-col gap-[2px]">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group)}
                    aria-expanded={isOpen}
                    className="flex h-[32px] w-full shrink-0 items-center gap-[6px] rounded-[8px] px-[8px] text-left transition-colors duration-base ease-out hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  >
                    <Icon
                      className="size-4 shrink-0 text-[var(--text-primary)]"
                      size={16}
                      strokeWidth={SIDEBAR_ICON_STROKE}
                      absoluteStrokeWidth
                      aria-hidden
                    />
                    <span className="flex-1 truncate text-body text-[var(--text-primary)]">
                      {label}
                    </span>
                    <span className="shrink-0 text-body text-[var(--text-muted)]">
                      {items.length}
                    </span>
                  </button>

                  {isOpen ? (
                    <div className="flex w-full flex-col gap-[2px] pl-[22px]">
                      {visible.map((item) => (
                        <PriorityRow key={item.id} item={item} />
                      ))}
                      {!showAll && items.length > visible.length ? (
                        <button
                          type="button"
                          onClick={() => setExpanded((current) => ({ ...current, [group]: true }))}
                          className="h-[28px] w-full rounded-[8px] px-[8px] text-left text-small text-[var(--text-muted)] transition-colors duration-base ease-out hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                        >
                          {t("priority.showMore")}
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}

function PriorityRow({ item }: { item: PriorityItem }) {
  const { t } = useTranslation();
  const { token, labelKey } = KIND_PRESENTATION[item.kind];
  const label = t(labelKey);
  return (
    <HoverCard
      side="right"
      align="start"
      content={
        <div className="flex flex-col gap-[4px]">
          <div className="flex items-start justify-between gap-[8px]">
            <span className="text-small text-[var(--text-primary)]">{item.title}</span>
            <span className="shrink-0 text-small text-[var(--text-muted)]">
              {compactAge(item.at)}
            </span>
          </div>
          <div className="flex items-center gap-[6px]">
            <StatusDot token={token} />
            <span className="text-small text-[var(--text-secondary)]">{label}</span>
          </div>
        </div>
      }
    >
      <div>
        <SidebarRecentItem
          to={item.href}
          title={item.title}
          singleLine
          onClick={closePriority}
          aria-label={`${item.title}, ${label.toLowerCase()}`}
          inlineTrailing={<StatusDot token={token} />}
        />
      </div>
    </HoverCard>
  );
}
