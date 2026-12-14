/**
 * Per-turn config stamp (plan B5 / design §4.9): a thin, low-contrast line
 * above an assistant turn recording what actually ran, e.g.
 *
 *   Legal · Flash-Lite · Dataroom: whole · Rerank: standard
 */
import { Fragment } from "react";

import { cn } from "~/utils/cn";

import { stampSegments, type TurnStamp } from "./chat-turn-stamp-core";

export type ChatTurnConfigStampProps = {
  /** What produced the turn: the agent's name, the model's label, and the dataroom and rerank settings. */
  stamp: TurnStamp;
  className?: string;
};

/**
 * A thin, low-contrast line above an assistant turn that records what produced
 * it: the agent, the model, and the dataroom and rerank settings, such as
 * "Legal · Gemini 3.1 Flash-Lite · Dataroom: whole · Rerank: standard". The
 * dataroom segment is left out when the dataroom is off, and the rerank segment
 * when rerank or the dataroom is off.
 */
export function ChatTurnConfigStamp({ stamp, className }: ChatTurnConfigStampProps) {
  const segments = stampSegments(stamp);
  return (
    <div
      className={cn("flex flex-wrap items-center gap-x-1 text-small text-[var(--text-muted)]", className)}
    >
      {segments.map((segment, index) => (
        <Fragment key={segment.kind}>
          {index > 0 ? <span aria-hidden>·</span> : null}
          <span>{segment.text}</span>
        </Fragment>
      ))}
    </div>
  );
}
