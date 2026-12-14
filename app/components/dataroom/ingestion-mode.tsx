import type { ReactNode } from "react";
import * as Lucide from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "~/components/ui/atoms/badge";
import { cn } from "~/utils/cn";

export type IngestionMode = "ocr" | "hybrid" | "llm";

export const INGESTION_MODES: readonly IngestionMode[] = ["ocr", "hybrid", "llm"];

export const RECOMMENDED_INGESTION_MODE: IngestionMode = "hybrid";

const AI_USD_PER_IMAGE = [0.01, 0.08] as const;

export function estimateAiCost(images: number): string {
  const [low, high] = AI_USD_PER_IMAGE.map((usd) => usd * images);
  return `$${low.toFixed(2)}–$${high.toFixed(2)}`;
}

const MODE_ICONS: Record<IngestionMode, Lucide.LucideIcon> = {
  ocr: Lucide.ScanText,
  hybrid: Lucide.ScanEye,
  llm: Lucide.Sparkles,
};

const LEVELS: Record<IngestionMode, { accuracy: number; cost: number; speed: number }> = {
  ocr: { accuracy: 2, cost: 0, speed: 3 },
  hybrid: { accuracy: 3, cost: 1, speed: 2 },
  llm: { accuracy: 3, cost: 3, speed: 1 },
};

export type IngestionModeCopy = {
  title: string;
  summary: string;
  accuracy: string;
  cost: string;
  speed: string;
};

export function useIngestionModeCopy({
  threshold,
}: {
  threshold?: number;
}): Record<IngestionMode, IngestionModeCopy> {
  const { t } = useTranslation("common");
  const percent = threshold === undefined ? "" : `${Math.round(threshold * 100)}%`;
  return {
    ocr: {
      title: t("settings.ingestionMode.ocr.title", "Scan only"),
      summary: t(
        "settings.ingestionMode.ocr.summary",
        "Fast and free. May misread handwriting, stamps or faint scans.",
      ),
      accuracy: t("settings.ingestionMode.ocr.accuracy", "Good"),
      cost: t("settings.ingestionMode.ocr.cost", "None"),
      speed: t("settings.ingestionMode.ocr.speed", "Fastest"),
    },
    hybrid: {
      title: t("settings.ingestionMode.hybrid.title", "Scan + AI"),
      summary: percent
        ? t(
            "settings.ingestionMode.hybrid.summaryThreshold",
            "AI re-checks only the images the scan is less than {{percent}} sure of.",
            { percent },
          )
        : t(
            "settings.ingestionMode.hybrid.summary",
            "AI re-checks only the images the scan is unsure of.",
          ),
      accuracy: t("settings.ingestionMode.hybrid.accuracy", "Very high"),
      cost: t("settings.ingestionMode.hybrid.cost", "Low"),
      speed: t("settings.ingestionMode.hybrid.speed", "Fast"),
    },
    llm: {
      title: t("settings.ingestionMode.llm.title", "AI for all images"),
      summary: t(
        "settings.ingestionMode.llm.summary",
        "AI reads every image. Best for forms, handwriting and diagrams.",
      ),
      accuracy: t("settings.ingestionMode.llm.accuracy", "Highest"),
      cost: t("settings.ingestionMode.llm.cost", "Higher"),
      speed: t("settings.ingestionMode.llm.speed", "Slower"),
    },
  };
}

export function IngestionModeCard({
  mode,
  name,
  copy,
  selected,
  disabled = false,
  recommended = false,
  onSelect,
  children,
}: {
  mode: IngestionMode;
  name: string;
  copy: IngestionModeCopy;
  selected: boolean;
  disabled?: boolean;
  recommended?: boolean;
  onSelect: (mode: IngestionMode) => void;
  children?: ReactNode;
}) {
  const { t } = useTranslation("common");
  const Icon = MODE_ICONS[mode];
  const levels = LEVELS[mode];
  return (
    <label
      className={cn(
        "flex h-full flex-col gap-3 rounded-[12px] border border-solid bg-[var(--bg-primary)] p-4 transition-[border-color,box-shadow,opacity] duration-base ease-out has-[:focus-visible]:shadow-[var(--shadow-focus)]",
        disabled ? "cursor-default" : "cursor-pointer",
        disabled && !selected && "opacity-60",
        selected
          ? "border-accent-orange ring-1 ring-accent-orange"
          : cn("border-border-default", !disabled && "hover:border-border-strong"),
      )}
    >
      <input
        type="radio"
        name={name}
        value={mode}
        checked={selected}
        disabled={disabled}
        onChange={() => onSelect(mode)}
        className="sr-only"
      />
      <span className="flex items-start justify-between gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-[var(--bg-secondary)]">
          <Icon className="size-4 text-[var(--text-secondary)]" strokeWidth={2} aria-hidden />
        </span>
        {selected ? (
          <Lucide.CircleCheck
            className="size-[18px] shrink-0 text-[var(--accent-orange)]"
            strokeWidth={2}
            aria-hidden
          />
        ) : (
          <Lucide.Circle
            className="size-[18px] shrink-0 text-[var(--border-default)]"
            strokeWidth={2}
            aria-hidden
          />
        )}
      </span>
      <span className="flex flex-col gap-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-body font-semibold text-[var(--text-primary)]">{copy.title}</span>
          {recommended ? (
            <Badge variant="warning" size="sm">
              {t("settings.ingestionMode.recommended", "Recommended")}
            </Badge>
          ) : null}
        </span>
        <span className="text-small leading-[16px] text-[var(--text-muted)]">{copy.summary}</span>
      </span>
      <span className="mt-auto flex flex-col gap-1.5 border-t border-solid border-border-subtle pt-3">
        <Meter
          label={t("settings.ingestionMode.accuracy", "Accuracy")}
          level={levels.accuracy}
          value={copy.accuracy}
        />
        <Meter
          label={t("settings.ingestionMode.cost", "AI cost")}
          level={levels.cost}
          value={copy.cost}
        />
        <Meter
          label={t("settings.ingestionMode.speed", "Speed")}
          level={levels.speed}
          value={copy.speed}
        />
      </span>
      {children}
    </label>
  );
}

function Meter({ label, level, value }: { label: string; level: number; value: string }) {
  return (
    <span className="flex items-center gap-2 text-small leading-[16px]">
      <span className="w-[64px] shrink-0 text-[var(--text-muted)]">{label}</span>
      <span className="flex gap-[3px]" aria-hidden>
        {[1, 2, 3].map((dot) => (
          <span
            key={dot}
            className={cn(
              "size-[6px] rounded-full",
              dot <= level ? "bg-[var(--text-secondary)]" : "bg-[var(--border-default)]",
            )}
          />
        ))}
      </span>
      <span className="min-w-0 truncate text-[var(--text-primary)]">{value}</span>
    </span>
  );
}
