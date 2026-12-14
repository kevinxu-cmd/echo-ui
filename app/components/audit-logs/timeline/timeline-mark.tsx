import type { CSSProperties } from "react";

import type { AuditTone } from "~/utils/run-audit";
import { Tooltip } from "~/components/ui/molecules/tooltip";

const TONE_COLOR: Record<AuditTone, string> = {
  neutral: "var(--text-secondary)",
  warn: "var(--accent-dark-yellow)",
  error: "var(--accent-red)",
};

export type TimelineMarkSpec = { id: string; pct: number; tone: AuditTone; title: string };

export const TIMELINE_MARK_PX = 7;

/**
 * A small diamond on a run timeline for a record the audit captured, colored by
 * its tone.
 */
export function TimelineMark({
  pct,
  tone,
  title,
  className,
  style,
}: {
  pct: number;
  tone: AuditTone;
  title: string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <Tooltip label={title}>
      <span
        className={`absolute -translate-x-1/2 rotate-45 rounded-[1.5px] shadow-[0_0_0_1.5px_var(--bg-primary)] ${className ?? ""}`}
        style={{
          left: `${pct}%`,
          width: TIMELINE_MARK_PX,
          height: TIMELINE_MARK_PX,
          backgroundColor: TONE_COLOR[tone],
          ...style,
        }}
        aria-hidden
      />
    </Tooltip>
  );
}
