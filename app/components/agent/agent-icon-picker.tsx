import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { LucideIcon } from "lucide-react";

import { ProviderIcon } from "~/components/icons/provider-icon";
import {
  AGENT_COLOR_OPTIONS,
  AGENT_ICON_POPULAR,
  filterLucideIconNames,
  isAgentPresetColor,
  LUCIDE_ICON_NAMES,
  normalizeAgentIconColor,
  normalizeAgentIconName,
  resolveAgentLucideIcon,
} from "~/utils/agent-icons";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/molecules/popover";
import { SearchInput } from "~/components/ui/molecules/search-input";
import { Tooltip } from "~/components/ui/molecules/tooltip";
import { isImeComposing } from "~/lib/keyboard";

type AgentIconBadgeProps = {
  iconName?: string | null;
  providerSlug?: string | null;
  color?: string | null;
  size?: "xxs" | "xs" | "sm" | "md";
  className?: string;
};

const AGENT_ICON_BADGE_SIZES = {
  xxs: { box: "size-5 rounded-[6px]", icon: "size-3", px: 12 },
  xs: { box: "size-6 rounded-[8px]", icon: "size-[14px]", px: 14 },
  sm: { box: "size-9 rounded-[14px]", icon: "size-[18px]", px: 18 },
  md: { box: "size-10 rounded-[15px]", icon: "size-5", px: 20 },
} as const;

export function AgentIconBadge({
  iconName,
  providerSlug,
  color,
  size = "md",
  className = "",
}: AgentIconBadgeProps) {
  const Icon = resolveAgentLucideIcon(normalizeAgentIconName(iconName));
  const { box, icon: iconSize, px } = AGENT_ICON_BADGE_SIZES[size];
  if (!Icon && !providerSlug) return null;
  return (
    <div
      className={`flex shrink-0 items-center justify-center border-[1.4px] border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] ${box} ${className}`.trim()}
      aria-hidden
    >
      {providerSlug ? (
        <ProviderIcon slug={providerSlug} size={px} />
      ) : (
        Icon && (
          <Icon
            className={iconSize}
            style={{ color: normalizeAgentIconColor(color) }}
            strokeWidth={2}
          />
        )
      )}
    </div>
  );
}

function IconGridButton({
  name,
  selected,
  color,
  onSelect,
}: {
  name: string;
  selected: boolean;
  color: string;
  onSelect: (name: string) => void;
}) {
  const Icon = resolveAgentLucideIcon(name) as LucideIcon | null;
  if (!Icon) return null;
  return (
    <Tooltip label={name}>
      <button
        type="button"
        aria-label={name}
        aria-pressed={selected}
        onClick={() => onSelect(name)}
        className={`flex size-9 items-center justify-center rounded-[8px] border border-solid transition-colors focus:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
          selected
            ? "border-[var(--accent-orange)] bg-[var(--accent-orange)]/10"
            : "border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-tertiary)]"
        }`}
      >
        <Icon className="size-4" style={{ color: normalizeAgentIconColor(color) }} strokeWidth={2} aria-hidden />
      </button>
    </Tooltip>
  );
}

type AgentIconPickerProps = {
  iconName: string;
  color: string;
  onIconChange: (iconName: string) => void;
  onColorChange: (color: string) => void;
  disabled?: boolean;
};

export function AgentIconPicker({
  iconName,
  color,
  onIconChange,
  onColorChange,
  disabled = false,
}: AgentIconPickerProps) {
  const { t } = useTranslation("common");
  const [open, setOpen] = useState(false);
  const [iconSearch, setIconSearch] = useState("");
  const [browseAllIcons, setBrowseAllIcons] = useState(false);
  const [hexDraft, setHexDraft] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const normalizedIcon = normalizeAgentIconName(iconName);
  const normalizedColor = normalizeAgentIconColor(color);
  const usingPresetColor = isAgentPresetColor(normalizedColor);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setHexDraft(normalizedColor);
    } else {
      setIconSearch("");
      setBrowseAllIcons(false);
    }
  };

  const iconNamesToShow = useMemo(() => {
    const q = iconSearch.trim();
    if (q) return filterLucideIconNames(q, 200);
    if (browseAllIcons) return [...LUCIDE_ICON_NAMES];
    return [...AGENT_ICON_POPULAR];
  }, [iconSearch, browseAllIcons]);

  const iconListHint = useMemo(() => {
    const q = iconSearch.trim();
    if (q) {
      const total = filterLucideIconNames(q, Number.POSITIVE_INFINITY).length;
      if (total > iconNamesToShow.length) {
        return t("agent.iconMatchesCapped", {
          shown: iconNamesToShow.length,
          total,
          defaultValue: "Showing {{shown}} of {{total}} matches; refine your search.",
        });
      }
      return total === 0
        ? t("agent.iconNoMatches", "No icons match your search.")
        : t("agent.iconMatchCount", { count: total, defaultValue: "{{count}} icons" });
    }
    if (browseAllIcons) return t("agent.iconLibraryCount", { count: LUCIDE_ICON_NAMES.length, defaultValue: "{{count}} Lucide icons" });
    return t("agent.iconPopularHint", "Popular picks. Search or browse all for more.");
  }, [iconSearch, browseAllIcons, iconNamesToShow.length, t]);

  const commitHexDraft = () => {
    const next = normalizeAgentIconColor(hexDraft);
    onColorChange(next);
    setHexDraft(next);
  };

  return (
    <Popover open={open && !disabled} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={disabled ? t("agent.iconLabel", "Agent icon") : t("agent.chooseIconAndColor", "Choose agent icon and color")}
          className={`flex size-10 shrink-0 items-center justify-center rounded-[8px] p-0 transition-colors focus:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
            disabled ? "cursor-default" : "cursor-pointer hover:bg-[var(--bg-tertiary)]"
          }`}
        >
          <AgentIconBadge iconName={normalizedIcon} color={normalizedColor} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        collisionPadding={16}
        className="w-[min(20rem,calc(100vw-2rem))]"
        onOpenAutoFocus={(event) => {
          // Start in the search field rather than on the panel.
          event.preventDefault();
          searchRef.current?.focus();
        }}
      >
        <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">{t("agent.icon", "Icon")}</p>
        <SearchInput
          size="sm"
          className="mb-2"
          ref={searchRef}
          value={iconSearch}
          onValueChange={setIconSearch}
          placeholder={t("agent.searchIconsPlaceholder", "Search {{count}} icons…", { count: LUCIDE_ICON_NAMES.length })}
          aria-label={t("agent.searchIconsLabel", "Search Lucide icons")}
        />
        {!iconSearch.trim() && !browseAllIcons ? (
          <button
            type="button"
            onClick={() => setBrowseAllIcons(true)}
            className="mb-2 w-full rounded-[8px] border border-dashed border-[var(--border-default)] bg-[var(--bg-secondary)] px-2 py-1.5 text-small font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-subtle)] hover:bg-[var(--bg-tertiary)]/40 focus:outline-none focus-visible:shadow-[var(--shadow-focus)]"
          >
            {t("agent.browseAllIcons", "Browse all {{count}} icons", { count: LUCIDE_ICON_NAMES.length })}
          </button>
        ) : null}
        <p className="mb-1.5 text-[11px] leading-snug text-[var(--text-muted)]">{iconListHint}</p>
        <div className="mb-3 grid max-h-44 grid-cols-5 gap-1 overflow-y-auto">
          {iconNamesToShow.map((name) => (
            <IconGridButton
              key={name}
              name={name}
              selected={name === normalizedIcon}
              color={normalizedColor}
              onSelect={onIconChange}
            />
          ))}
        </div>

        <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-[var(--text-secondary)]">{t("agent.color", "Color")}</p>
        <p className="mb-2 text-[11px] leading-snug text-[var(--text-muted)]">
          {t("agent.colorHint", "Tap a swatch, or use the picker for any color.")}
        </p>
        <div className="mb-3 grid grid-cols-9 gap-1.5">
          {AGENT_COLOR_OPTIONS.map((option) => {
            const selected = option.hex.toLowerCase() === normalizedColor.toLowerCase();
            return (
              <Tooltip key={option.id} label={option.label}>
                <button
                  type="button"
                  aria-label={option.label}
                  aria-pressed={selected}
                  onClick={() => {
                    onColorChange(option.hex);
                    setHexDraft(option.hex);
                  }}
                  className={`size-6 rounded-full border-2 transition-transform focus:outline-none focus-visible:shadow-[var(--shadow-focus)] ${
                    selected ? "scale-110 border-[var(--text-primary)]" : "border-transparent hover:scale-105"
                  }`}
                  style={{ backgroundColor: option.hex }}
                />
              </Tooltip>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <Tooltip label={t("agent.customColor", "Custom color")}>
            <label
              className={`relative flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 transition-transform ${
                !usingPresetColor ? "scale-110 border-[var(--text-primary)]" : "border-[var(--border-subtle)] hover:scale-105"
              }`}
            >
              <span
                className="size-7 rounded-full border border-solid border-[var(--border-subtle)]"
                style={{ backgroundColor: normalizedColor }}
                aria-hidden
              />
              <input
                type="color"
                value={normalizedColor}
                onChange={(e) => {
                  const next = normalizeAgentIconColor(e.target.value);
                  onColorChange(next);
                  setHexDraft(next);
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label={t("agent.customColorPicker", "Custom color picker")}
              />
            </label>
          </Tooltip>
          <input
            type="text"
            value={hexDraft}
            onChange={(e) => setHexDraft(e.target.value)}
            onBlur={commitHexDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !isImeComposing(e)) {
                e.preventDefault();
                commitHexDraft();
              }
            }}
            placeholder="#db2777"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1.5 font-mono text-small tracking-mono text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] hover:border-[var(--border-default)] focus:border-[var(--border-default)] focus:shadow-[var(--shadow-focus)] focus:outline-none"
            aria-label={t("agent.customHexColor", "Custom hex color")}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
