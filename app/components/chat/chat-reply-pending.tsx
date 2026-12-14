import { ThinkingIndicator } from "~/components/ui/molecules/thinking-indicator";

export function ChatReplyPending({
  reasoning,
  thinkingLabel,
  waitingLabel,
}: {
  reasoning?: string;
  thinkingLabel: string;
  waitingLabel: string;
}) {
  if (reasoning) return <ThinkingIndicator className="py-2" label={thinkingLabel} showElapsed />;
  return <ThinkingIndicator className="py-2" label="" aria-label={waitingLabel} />;
}
