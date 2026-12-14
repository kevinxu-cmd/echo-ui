import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CircleDashed, CornerDownLeft, Info, Plus, TextCursorInput, X } from "lucide-react";

import { Tooltip } from "~/components/ui/molecules/tooltip";
import { PanelSection } from "~/components/ui/organisms/detail-panel";
import { isImeComposing } from "~/lib/keyboard";

const ROW_CLASS = "group/item flex min-h-9 min-w-0 items-center gap-2 px-2.5 py-1.5";
const REMOVE_CLASS =
  "-m-1 flex size-5 shrink-0 items-center justify-center rounded-[4px] text-[var(--text-muted)] opacity-0 transition-opacity duration-base ease-out hover:text-[var(--text-secondary)] focus-visible:opacity-100 focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)] group-hover/item:opacity-100 [@media(hover:none)]:opacity-100";

/** The section title's (i): what used to be a paragraph under every title. */
function SectionInfo({ label, text }: { label: string; text: string }) {
  const { t } = useTranslation("common");
  return (
    <Tooltip label={<span className="block max-w-[240px]">{text}</span>} side="top" align="start">
      <button
        type="button"
        aria-label={t("workflow.sectionInfo", { label, defaultValue: "About {{label}}" })}
        className="-m-1 flex size-5 shrink-0 items-center justify-center rounded-[4px] text-[var(--text-muted)] hover:text-[var(--text-secondary)] focus-visible:outline-none focus-visible:shadow-[var(--shadow-focus)]"
      >
        <Info className="size-3" strokeWidth={2} aria-hidden />
      </button>
    </Tooltip>
  );
}

/**
 * Each item renders as what it becomes, so the list explains itself: `lead`
 * and `trail` draw the item's role (a blank field, an unchecked line).
 */
function ItemListSection({
  title,
  info,
  addLabel,
  items,
  onChange,
  lead,
  trail,
}: {
  title: string;
  info: string;
  addLabel: string;
  items: string[];
  onChange: (next: string[]) => void;
  lead?: ReactNode;
  trail: ReactNode;
}) {
  const { t } = useTranslation("common");
  const [draft, setDraft] = useState("");
  const [composing, setComposing] = useState(false);
  const add = () => {
    const item = draft.trim();
    if (item && !items.includes(item)) onChange([...items, item]);
    setDraft("");
  };

  return (
    <PanelSection variant="label" label={title} adornment={<SectionInfo label={title} text={info} />}>
      <div className="flex max-w-[347px] flex-col divide-y divide-solid divide-[var(--border-subtle)] overflow-hidden rounded-[10px] border border-solid border-[var(--border-default)] bg-[var(--bg-primary)]">
        {items.length > 0 ? (
          <ul className="m-0 flex list-none flex-col divide-y divide-solid divide-[var(--border-subtle)] p-0">
            {items.map((item) => (
              <li key={item} className={ROW_CLASS}>
                {lead}
                <span className="min-w-0 flex-1 truncate text-small font-medium text-[var(--text-primary)]">{item}</span>
                {trail}
                <button
                  type="button"
                  className={REMOVE_CLASS}
                  aria-label={t("workflow.variables.remove", { name: item, defaultValue: "Remove {{name}}" })}
                  onClick={() => onChange(items.filter((i) => i !== item))}
                >
                  <X className="size-3" strokeWidth={2} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <label className={`${ROW_CLASS} cursor-text`}>
          <Plus className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />
          <input
            aria-label={addLabel}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !composing && !isImeComposing(e)) {
                e.preventDefault();
                add();
              }
            }}
            onBlur={add}
            placeholder={addLabel}
            className="min-w-0 flex-1 text-ellipsis bg-transparent text-small text-[var(--text-primary)] placeholder:text-[var(--text-disabled)] focus-visible:outline-none"
          />
          {draft.trim() ? (
            <kbd className="flex size-5 shrink-0 items-center justify-center rounded-[4px] border border-solid border-[var(--border-default)] text-[var(--text-muted)]">
              <CornerDownLeft className="size-3" strokeWidth={2} aria-hidden />
            </kbd>
          ) : null}
        </label>
      </div>
    </PanelSection>
  );
}

export function AgentVariablesSection({
  variables,
  onChange,
}: {
  variables: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <ItemListSection
      title={t("workflow.variables.title", "Run inputs")}
      info={t(
        "workflow.variables.hint",
        "Whoever runs the workflow fills these in before this step. The agent gets them with its Input.",
      )}
      addLabel={t("workflow.variables.add", "Add a field, e.g. Order number")}
      items={variables}
      onChange={onChange}
      // A blank form field: the runner fills it in.
      lead={<TextCursorInput className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />}
      trail={
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
          {t("workflow.variables.filledAtRun", "Filled at run")}
        </span>
      }
    />
  );
}

export function RequiredInfoSection({
  items,
  onChange,
}: {
  items: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation("common");
  return (
    <ItemListSection
      title={t("workflow.requiredInfo.title", "Must find")}
      info={t(
        "workflow.requiredInfo.hint",
        "The agent must put these in its reply for the next step. If one is missing, the run pauses and asks for it.",
      )}
      addLabel={t("workflow.requiredInfo.add", "Add an item, e.g. Tax ID")}
      items={items}
      onChange={onChange}
      // An unticked checklist line: the agent ticks it off by finding it.
      lead={<CircleDashed className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={2} aria-hidden />}
      trail={
        <span className="shrink-0 text-[11px] text-[var(--text-muted)]">
          {t("workflow.requiredInfo.row", "Asked if missing")}
        </span>
      }
    />
  );
}
