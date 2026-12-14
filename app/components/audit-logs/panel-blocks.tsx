import { useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "~/utils/cn";
import { Tooltip } from "~/components/ui/molecules/tooltip";

export function Fact({
  label,
  value,
  title,
}: {
  label: string;
  value: ReactNode;
  title?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-[3px]">
      <dt className="shrink-0 text-small leading-[18px] text-[var(--text-muted)]">{label}</dt>
      <Tooltip label={title}>
        <dd
          className="m-0 min-w-0 truncate text-right text-small font-medium leading-[18px] tabular-nums text-[var(--text-primary)]"
        >
          {value}
        </dd>
      </Tooltip>
    </div>
  );
}

export function FactList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("m-0 flex flex-col", className)}>{children}</dl>;
}

export function MonoBlock({
  value,
  tone = "default",
}: {
  value: string;
  tone?: "default" | "danger";
}) {
  if (tone === "danger") {
    return (
      <div
        className="rounded-[10px] border border-solid px-3 py-2.5"
        style={{
          backgroundColor: "var(--accent-red-tint)",
          borderColor: "color-mix(in srgb, var(--accent-red) 20%, transparent)",
        }}
      >
        <p className="whitespace-pre-wrap break-words text-small leading-[20px] text-[var(--accent-dark-red,var(--accent-red))]">
          {value}
        </p>
      </div>
    );
  }
  return (
    <p className="whitespace-pre-wrap break-words text-small leading-[20px] text-[var(--text-secondary)]">
      {value}
    </p>
  );
}

export function ClampedText({
  text,
  clampLines,
  className,
  style,
  textClassName,
}: {
  text: string;
  clampLines: number;
  className?: string;
  style?: CSSProperties;
  textClassName?: string;
}) {
  const { t } = useTranslation("common");
  const [expanded, setExpanded] = useState(false);
  const [clampable, setClampable] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    setExpanded(false);
  }, [text]);

  useLayoutEffect(() => {
    const el = textRef.current;
    if (el == null || expanded) return;
    const measure = () => setClampable(el.scrollHeight - el.clientHeight > 1);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text, expanded, clampLines]);

  const clampStyle: CSSProperties | undefined = expanded
    ? undefined
    : {
        display: "-webkit-box",
        WebkitBoxOrient: "vertical",
        WebkitLineClamp: clampLines,
        overflow: "hidden",
      };

  return (
    <div className={className} style={style}>
      <p
        ref={textRef}
        className={cn("whitespace-pre-wrap break-words text-body leading-[22px]", textClassName)}
        style={clampStyle}
      >
        {text}
      </p>
      {clampable || expanded ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-1 rounded text-small font-medium text-[var(--text-muted)] transition-colors duration-fast ease-out hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
        >
          {expanded ? t("logs.showLess", "Show less") : t("logs.showMore", "Show more")}
        </button>
      ) : null}
    </div>
  );
}

export function PanelQuote({
  children,
  color = "var(--border-default)",
  className,
}: {
  children: ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("border-l-2 border-solid pl-3", className)}
      style={{ borderLeftColor: color }}
    >
      {children}
    </div>
  );
}

export function PanelHero({
  label,
  value,
  color,
  children,
}: {
  label: string;
  value: string;
  color: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
      <span className="basis-full text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
        {label}
      </span>
      <span
        className="text-[24px] font-medium leading-[28px] tabular-nums"
        style={{ color }}
      >
        {value}
      </span>
      {children}
    </div>
  );
}

export function PanelEmptyLine({ children }: { children: ReactNode }) {
  return <p className="text-small leading-[18px] text-[var(--text-muted)]">{children}</p>;
}
