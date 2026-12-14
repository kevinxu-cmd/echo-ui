import { Workflow } from "lucide-react";

export function WorkflowGlyph() {
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-[8px] border border-solid border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
      aria-hidden
    >
      <Workflow className="size-4 text-[var(--text-muted)]" strokeWidth={2} />
    </span>
  );
}
