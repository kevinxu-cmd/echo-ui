import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Play } from "lucide-react";

import { Button } from "~/components/ui/atoms/button";
import {
  MENU_SECTION_MAX_ROWS,
  Menu,
  MenuContent,
  MenuItem,
  MenuScroll,
  MenuTrigger,
} from "~/components/ui/molecules/menu";
import { triggerIcon, triggerLabel } from "~/components/workflow/workflow-card-logic";
import { MenuFilterInput } from "~/components/runs/menu-filter-input";

export type RunnableWorkflow = { id: string; name: string; triggerKinds: string[] };

/**
 * The Runs page's quick launcher: a workflow picker and a Run now button. The
 * picker lists the workflows the reader can run, each with its trigger type,
 * and adds a filter field when there are more than ten. Run now stays disabled
 * until a workflow is chosen, and reads Starting… while `busy`.
 *
 * It is controlled: `selected` and `onSelect` hold the choice, and `onRun`
 * receives the chosen workflow. With no workflows to run, the picker is
 * disabled and says so.
 */
export function RunsLauncher({
  workflows,
  selected,
  onSelect,
  busy,
  onRun,
}: {
  /** The workflows the reader can run, each with its trigger kinds. */
  workflows: readonly RunnableWorkflow[];
  /** The chosen workflow, or null before one is chosen. */
  selected: RunnableWorkflow | null;
  /** Called with the id of the workflow the reader picks. */
  onSelect: (workflowId: string) => void;
  /** True while a run is starting; Run now reads Starting… and is disabled. */
  busy: boolean;
  /** Called with the chosen workflow when the reader clicks Run now. */
  onRun: (workflow: RunnableWorkflow) => void;
}) {
  const { t } = useTranslation("common");
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const showFilter = workflows.length > MENU_SECTION_MAX_ROWS;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return workflows;
    return workflows.filter((workflow) => workflow.name.toLowerCase().includes(needle));
  }, [workflows, query]);

  const empty = workflows.length === 0;

  const SelectedGlyph = selected ? triggerIcon(selected.triggerKinds[0] ?? "manual") : null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 px-6 py-3">
      <Menu onOpenChange={(open) => !open && setQuery("")}>
        <MenuTrigger asChild>
          <button
            type="button"
            disabled={empty}
            className="inline-flex h-9 min-w-[220px] max-w-[320px] shrink-0 items-center justify-between gap-2 rounded-[10px] border border-solid border-border-subtle bg-[var(--bg-secondary)] px-3 text-small font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-default)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] disabled:cursor-not-allowed disabled:text-[var(--text-disabled)]"
          >
            <span className="flex min-w-0 items-center gap-2">
              {SelectedGlyph ? (
                <SelectedGlyph
                  className="size-4 shrink-0 text-[var(--text-secondary)]"
                  strokeWidth={2}
                  aria-hidden
                />
              ) : null}
              <span className={selected ? "truncate" : "truncate text-[var(--text-muted)]"}>
                {selected?.name ??
                  (empty
                    ? t("runs.launcherEmpty", "No workflows you can run")
                    : t("runs.launcherPlaceholder", "Choose a workflow"))}
              </span>
            </span>
            <ChevronDown className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
          </button>
        </MenuTrigger>
        <MenuContent
          align="start"
          className="w-[320px] rounded-[12px]"
          onOpenAutoFocus={(event) => {
            if (!showFilter) return;
            event.preventDefault();
            inputRef.current?.focus();
          }}
        >
          {showFilter ? (
            <MenuFilterInput ref={inputRef} value={query} onChange={setQuery} />
          ) : null}
          {filtered.length === 0 ? (
            <MenuItem disabled>{t("runs.launcherNoMatch", "No workflows match.")}</MenuItem>
          ) : (
            <MenuScroll>
              {filtered.map((workflow) => {
                const kind = workflow.triggerKinds[0] ?? "manual";
                const Glyph = triggerIcon(kind);
                return (
                  <MenuItem
                    key={workflow.id}
                    icon={<Glyph strokeWidth={2} aria-hidden />}
                    shortcut={triggerLabel(kind)}
                    onSelect={() => onSelect(workflow.id)}
                  >
                    {workflow.name}
                  </MenuItem>
                );
              })}
            </MenuScroll>
          )}
        </MenuContent>
      </Menu>

      <Button
        variant="primary"
        size="md"
        disabled={selected == null || busy}
        className="h-9 shrink-0 gap-2 rounded-[10px] px-4"
        leftIcon={<Play className="size-4" strokeWidth={2} aria-hidden />}
        onClick={() => selected && onRun(selected)}
      >
        {busy ? t("runs.starting", "Starting…") : t("runs.runNow", "Run now")}
      </Button>
    </div>
  );
}
