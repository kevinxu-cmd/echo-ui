import type { WorkflowRunStatus } from "~/lib/workflows.mappers";
import { useRunStatusChip } from "~/components/runs/use-run-status-chip";

/**
 * A run's status as a small colored pill, such as Running, Succeeded, or
 * Failed, with a dot in the status color. The Runs table, the Audit Logs run
 * views, and global search use it wherever a run's status appears.
 */
export function RunStatusPill({ status }: { status: WorkflowRunStatus }) {
  const statusChip = useRunStatusChip();
  const chip = statusChip(status);
  return (
    <span
      className="inline-flex h-5 shrink-0 items-center gap-1.5 rounded-[10px] border border-solid pl-1.5 pr-2"
      style={{ backgroundColor: chip.bg, borderColor: chip.border }}
    >
      <span
        className="size-1.5 shrink-0 rounded-[2px]"
        style={{ backgroundColor: chip.color }}
        aria-hidden
      />
      <span
        className="whitespace-nowrap text-[11px] font-medium leading-none"
        style={{ color: chip.color }}
      >
        {chip.label}
      </span>
    </span>
  );
}
