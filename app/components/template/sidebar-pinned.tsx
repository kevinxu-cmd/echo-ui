import { useEffect, useMemo } from "react";
import { useLocation, useRevalidator, useRouteLoaderData } from "react-router";
import { PinOff } from "lucide-react";
import { useTranslation } from "react-i18next";

import { SidebarRecentItem } from "~/components/ui/molecules/sidebar-recent-item";
import { claimMissingPinsRetry, usePins, useServerPins } from "~/hooks/use-pins";
import { PIN_TYPE_META, pinHref, pinKey, type PinItemType, type PinLabel } from "~/lib/pin-types";
import { SIDEBAR_SECTION_ICON_STROKE } from "~/lib/sidebar-constants";
import { useScrollFade } from "~/lib/use-scroll-fade";
import type { loader as rootLoader } from "~/root";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export function visiblePins(
  serverPins: readonly PinLabel[],
  optimisticPins: readonly PinLabel[],
  isPinned: (itemType: PinItemType, itemId: string) => boolean,
): PinLabel[] {
  const seen = new Set<string>();
  const rows: PinLabel[] = [];
  for (const pin of [...serverPins, ...optimisticPins]) {
    const key = pinKey(pin.itemType, pin.itemId);
    if (seen.has(key) || !isPinned(pin.itemType, pin.itemId)) continue;
    seen.add(key);
    rows.push(pin);
  }
  return rows;
}

export function isActivePin(activePath: string, href: string): boolean {
  return activePath === href || activePath.startsWith(`${href}/`);
}

export function SidebarPinnedList({
  pins,
  activePath,
  onUnpin,
}: {
  pins: readonly PinLabel[];
  activePath: string;
  onUnpin: (pin: PinLabel) => void;
}) {
  const { t } = useTranslation("common");
  const scrollFade = useScrollFade<HTMLDivElement>();
  if (pins.length === 0) return null;

  return (
    <section
      aria-label={t("sidebar.pinned", "Pinned")}
      className="flex max-h-[288px] min-h-0 min-w-0 flex-col overflow-hidden"
    >
      <div
        ref={scrollFade.ref}
        style={scrollFade.style}
        className="flex min-h-0 flex-col gap-[2px] overflow-y-auto"
      >
        {pins.map((pin) => {
          const Icon = PIN_TYPE_META[pin.itemType].icon;
          const href = pinHref(pin);
          const title = pin.title || t("chat.untitled", "Untitled chat");
          return (
            <SidebarRecentItem
              key={pinKey(pin.itemType, pin.itemId)}
              to={href}
              title={title}
              active={isActivePin(activePath, href)}
              singleLine
              leading={
                <Icon
                  className="size-4 shrink-0 text-[var(--text-secondary)]"
                  size={16}
                  strokeWidth={SIDEBAR_SECTION_ICON_STROKE}
                  absoluteStrokeWidth
                  aria-hidden
                />
              }
              trailing={
                <Tooltip label={t("common.unpin", "Unpin")}>
                  <button
                    type="button"
                    onClick={() => onUnpin(pin)}
                    aria-label={`${t("common.unpin", "Unpin")} ${title}`}
                    className="flex size-[24px] items-center justify-center rounded-[6px] text-[var(--text-secondary)] transition-colors duration-base ease-out hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
                  >
                    <PinOff className="size-4" size={16} strokeWidth={SIDEBAR_SECTION_ICON_STROKE} absoluteStrokeWidth aria-hidden />
                  </button>
                </Tooltip>
              }
            />
          );
        })}
      </div>
    </section>
  );
}

export function useSidebarPins() {
  const rootPins = useRouteLoaderData<typeof rootLoader>("root")?.pins;
  const serverPins = useServerPins();
  const location = useLocation();
  const { revalidate } = useRevalidator();
  const pins = usePins();

  useEffect(() => {
    if (rootPins === null && claimMissingPinsRetry()) void revalidate();
  }, [rootPins, revalidate]);

  const rows = useMemo(
    () =>
      visiblePins(serverPins ?? [], pins.optimisticPins, (itemType, itemId) =>
        pins.isPinned(itemType, { id: itemId, pinned: true }),
      ),
    [serverPins, pins],
  );

  return {
    pins: rows,
    activePath: location.pathname,
    onUnpin: (pin: PinLabel) => {
      void pins.togglePin(pin.itemType, { id: pin.itemId, pinned: true });
    },
  };
}
