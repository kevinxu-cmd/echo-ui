import { useEffect, useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Badge } from "~/components/ui/atoms/badge";
import { Button } from "~/components/ui/atoms/button";
import { Checkbox } from "~/components/ui/atoms/checkbox";
import { Input } from "~/components/ui/atoms/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/molecules/select";
import { toast } from "~/components/ui/organisms/toaster";

const FONTS = [
  "white",
  "grey",
  "red",
  "yellow",
  "green",
  "blue",
  "other",
  "struck",
] as const;
const USES = ["exclude", "flag", "info"] as const;

type Font = (typeof FONTS)[number];
type Use = (typeof USES)[number];

export type TableStyleRule = {
  font: Font;
  columns: string[];
  meaning: string;
  use: Use;
  note?: string | null;
  style?: string | null;
};
export type TableNoteRule = { note: string; use: "exclude" };
export type TableColumnRule = {
  name: string;
  type: string;
  meaning: string;
  unit: string | null;
  low_confidence?: boolean;
  fill: "down" | "group" | null;
  group_date: boolean | null;
  has_fonts: boolean;
};
export type TableRules = {
  table_name: string;
  can_edit: boolean;
  style_rules: TableStyleRule[];
  note_rules: TableNoteRule[];
  columns: TableColumnRule[];
  edited: string[];
};

function same(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function rulesChanges(saved: TableRules, draft: TableRules) {
  const changes: Record<string, unknown> = {};
  if (!same(saved.style_rules, draft.style_rules)) {
    changes.style_rules = draft.style_rules;
  }
  if (!same(saved.note_rules, draft.note_rules)) {
    changes.note_rules = draft.note_rules;
  }
  const dates = (rules: TableRules) =>
    rules.columns.filter((c) => c.group_date).map((c) => c.name);
  if (!same(dates(saved), dates(draft))) changes.group_dates = dates(draft);
  const edited = Object.fromEntries(
    draft.columns
      .filter((column, i) => {
        const before = saved.columns[i]!;
        return column.meaning !== before.meaning || column.unit !== before.unit;
      })
      .map((c) => [c.name, { meaning: c.meaning, unit: c.unit || null }]),
  );
  if (Object.keys(edited).length) changes.columns = edited;
  return changes;
}

function RuleSelect<T extends string>({
  value,
  options,
  label,
  onChange,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  label: string;
  onChange: (value: T) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger size="sm" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="z-[130]">
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function TableRulesPanel({
  documentId,
  number,
  canEdit,
}: {
  documentId: string;
  number: number;
  canEdit: boolean;
}) {
  const { t } = useTranslation("common");
  const [saved, setSaved] = useState<TableRules | "error" | null>(null);
  const [draft, setDraft] = useState<TableRules | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(
      `/api/document-sheets/${encodeURIComponent(documentId)}?rules=${number}`,
    )
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((rules: TableRules) => live && setSaved(rules))
      .catch(() => live && setSaved("error"));
    return () => {
      live = false;
    };
  }, [documentId, number]);

  if (saved === null) {
    return (
      <Loader2
        className="size-4 animate-spin text-[var(--text-muted)]"
        aria-label={t("dataroom.tableRules.loading", "Loading rules")}
      />
    );
  }
  if (saved === "error") {
    return (
      <p className="text-caption text-[var(--text-muted)]">
        {t("dataroom.tableRules.loadFailed", "Could not load the rules.")}
      </p>
    );
  }

  const rules = draft ?? saved;
  const editable = canEdit && saved.can_edit;
  const fontColumns = rules.columns
    .filter((c) => c.has_fonts)
    .map((c) => c.name);
  const fontLabel = (font: Font) => t(`dataroom.tableRules.font.${font}`, font);
  const purposeLabel = (use: Use) => t(`dataroom.tableRules.use.${use}`, use);
  const filled = rules.columns.filter((c) => c.fill);
  const dated = rules.columns.filter((c) => c.group_date !== null);
  const valid =
    rules.style_rules.every((r) => r.meaning.trim() && r.columns.length) &&
    rules.note_rules.every((r) => r.note.trim()) &&
    rules.columns.every((c) => c.meaning.trim());
  const edit = (next: Partial<TableRules>) => setDraft({ ...rules, ...next });
  const setStyle = (at: number, next: Partial<TableStyleRule>) =>
    edit({
      style_rules: rules.style_rules.map((r, i) =>
        i === at ? { ...r, ...next } : r,
      ),
    });
  const setColumn = (at: number, next: Partial<TableColumnRule>) =>
    edit({
      columns: rules.columns.map((c, i) => (i === at ? { ...c, ...next } : c)),
    });

  async function save() {
    if (!draft || saved === null || saved === "error") return;
    setSaving(true);
    try {
      const response = await fetch(
        `/api/document-sheets/${encodeURIComponent(documentId)}`,
        {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            rules: number,
            changes: rulesChanges(saved, draft),
          }),
        },
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(
          (typeof data?.detail === "string" && data.detail) ||
            t("dataroom.tableRules.saveFailed", "Could not save the rules."),
        );
        return;
      }
      setSaved(data as TableRules);
      setDraft(null);
      toast.success(t("dataroom.tableRules.saved", "Rules saved."));
    } finally {
      setSaving(false);
    }
  }

  const heading = (text: string) => (
    <p className="mt-2 text-caption font-medium text-[var(--text-secondary)]">
      {text}
    </p>
  );
  const empty =
    !rules.style_rules.length &&
    !rules.note_rules.length &&
    !filled.length &&
    !dated.length;

  return (
    <section
      aria-label={t("dataroom.tableRules.title", "Rules")}
      className="mt-3 border-t border-solid border-[var(--border-subtle)] pt-2"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-small font-medium text-[var(--text-primary)]">
          {t("dataroom.tableRules.title", "Rules")}
        </p>
        {saved.edited.length ? (
          <Badge size="sm" variant="info">
            {t("dataroom.tableRules.edited", "Edited")}
          </Badge>
        ) : null}
      </div>
      <div className="max-h-72 space-y-1 overflow-auto">
        {empty && !draft ? (
          <p className="text-caption text-[var(--text-muted)]">
            {t(
              "dataroom.tableRules.none",
              "No rules were found in this sheet.",
            )}
          </p>
        ) : null}
        {rules.style_rules.length || draft
          ? heading(t("dataroom.tableRules.styleRules", "Font colours"))
          : null}
        {rules.style_rules.map((rule, i) =>
          draft ? (
            <div
              key={i}
              className="space-y-1 rounded-[6px] bg-[var(--bg-secondary)] p-1.5"
            >
              <div className="flex items-center gap-1">
                <RuleSelect
                  value={rule.font}
                  label={t("dataroom.tableRules.fontLabel", "Font")}
                  options={FONTS.map((f) => ({
                    value: f,
                    label: fontLabel(f),
                  }))}
                  onChange={(font) => setStyle(i, { font })}
                />
                <RuleSelect
                  value={rule.use}
                  label={t("dataroom.tableRules.purposeLabel", "Use")}
                  options={USES.map((u) => ({
                    value: u,
                    label: purposeLabel(u),
                  }))}
                  onChange={(use) => setStyle(i, { use })}
                />
                <Button
                  variant="secondary"
                  size="xs"
                  aria-label={t("dataroom.tableRules.remove", "Remove")}
                  onClick={() =>
                    edit({
                      style_rules: rules.style_rules.filter((_, k) => k !== i),
                    })
                  }
                >
                  <X className="size-3.5" aria-hidden />
                </Button>
              </div>
              <Input
                size="sm"
                value={rule.meaning}
                aria-label={t("dataroom.tableRules.meaning", "Meaning")}
                placeholder={t("dataroom.tableRules.meaning", "Meaning")}
                onChange={(e) => setStyle(i, { meaning: e.target.value })}
              />
              <div className="flex flex-wrap gap-x-2 gap-y-1">
                {fontColumns.map((name) => (
                  <label
                    key={name}
                    className="flex items-center gap-1 text-caption text-[var(--text-secondary)]"
                  >
                    <Checkbox
                      checked={rule.columns.includes(name)}
                      ariaLabel={name}
                      onChange={() =>
                        setStyle(i, {
                          columns: rule.columns.includes(name)
                            ? rule.columns.filter((c) => c !== name)
                            : [...rule.columns, name],
                        })
                      }
                    />
                    {name}
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <p key={i} className="text-small text-[var(--text-primary)]">
              {t(
                "dataroom.tableRules.styleRule",
                "{{font}} text in {{columns}}: {{meaning}}",
                {
                  font: fontLabel(rule.font),
                  columns: rule.columns.join(", "),
                  meaning: rule.meaning,
                },
              )}{" "}
              <span className="text-caption text-[var(--text-muted)]">
                ({purposeLabel(rule.use)})
              </span>
            </p>
          ),
        )}
        {draft && fontColumns.length ? (
          <Button
            variant="secondary"
            size="xs"
            onClick={() =>
              edit({
                style_rules: [
                  ...rules.style_rules,
                  {
                    font: "white",
                    columns: [fontColumns[0]!],
                    meaning: "",
                    use: "exclude",
                  },
                ],
              })
            }
          >
            <Plus className="size-3.5" aria-hidden />
            {t("dataroom.tableRules.addStyleRule", "Add colour rule")}
          </Button>
        ) : null}
        {rules.note_rules.length || draft
          ? heading(t("dataroom.tableRules.noteRules", "Notes"))
          : null}
        {rules.note_rules.map((rule, i) =>
          draft ? (
            <div key={i} className="flex items-center gap-1">
              <Input
                size="sm"
                value={rule.note}
                aria-label={t("dataroom.tableRules.note", "Note")}
                onChange={(e) =>
                  edit({
                    note_rules: rules.note_rules.map((r, k) =>
                      k === i ? { ...r, note: e.target.value } : r,
                    ),
                  })
                }
              />
              <Button
                variant="secondary"
                size="xs"
                aria-label={t("dataroom.tableRules.remove", "Remove")}
                onClick={() =>
                  edit({
                    note_rules: rules.note_rules.filter((_, k) => k !== i),
                  })
                }
              >
                <X className="size-3.5" aria-hidden />
              </Button>
            </div>
          ) : (
            <p key={i} className="text-small text-[var(--text-primary)]">
              {t(
                "dataroom.tableRules.noteRule",
                "The whole table does not apply: “{{note}}”",
                { note: rule.note },
              )}
            </p>
          ),
        )}
        {draft ? (
          <Button
            variant="secondary"
            size="xs"
            onClick={() =>
              edit({
                note_rules: [...rules.note_rules, { note: "", use: "exclude" }],
              })
            }
          >
            <Plus className="size-3.5" aria-hidden />
            {t("dataroom.tableRules.addNoteRule", "Add note")}
          </Button>
        ) : null}
        {filled.length || dated.length
          ? heading(t("dataroom.tableRules.fills", "Filled cells"))
          : null}
        {filled.map((column) => (
          <p
            key={column.name}
            className="text-small text-[var(--text-primary)]"
          >
            {column.fill === "down"
              ? t(
                  "dataroom.tableRules.fillDown",
                  "{{column}}: empty cells take the value above",
                  { column: column.name },
                )
              : t(
                  "dataroom.tableRules.fillGroup",
                  "{{column}}: empty cells take their group's value",
                  { column: column.name },
                )}
          </p>
        ))}
        {dated.map((column) => {
          const text = t(
            "dataroom.tableRules.groupDate",
            "{{column}}: one date per group applies to all its rows",
            { column: column.name },
          );
          return draft ? (
            <label
              key={column.name}
              className="flex items-center gap-1.5 text-small text-[var(--text-primary)]"
            >
              <Checkbox
                checked={Boolean(column.group_date)}
                ariaLabel={text}
                onChange={() =>
                  setColumn(rules.columns.indexOf(column), {
                    group_date: !column.group_date,
                  })
                }
              />
              {text}
            </label>
          ) : (
            <p
              key={column.name}
              className="text-small text-[var(--text-primary)]"
            >
              {text}{" "}
              <span className="text-caption text-[var(--text-muted)]">
                (
                {column.group_date
                  ? t("dataroom.tableRules.on", "on")
                  : t("dataroom.tableRules.off", "off")}
                )
              </span>
            </p>
          );
        })}
        {heading(t("dataroom.tableRules.columns", "Column meanings"))}
        {rules.columns.map((column, i) =>
          draft ? (
            <div key={column.name} className="space-y-0.5">
              <p className="truncate text-caption text-[var(--text-secondary)]">
                {column.name}
              </p>
              <div className="flex gap-1">
                <Input
                  size="sm"
                  value={column.meaning}
                  aria-label={t("dataroom.tableRules.columnMeaning", {
                    defaultValue: "Meaning of {{column}}",
                    column: column.name,
                  })}
                  onChange={(e) => setColumn(i, { meaning: e.target.value })}
                />
                <Input
                  size="sm"
                  className="w-20 shrink-0"
                  value={column.unit ?? ""}
                  placeholder={t("dataroom.tableRules.unit", "Unit")}
                  aria-label={t("dataroom.tableRules.columnUnit", {
                    defaultValue: "Unit of {{column}}",
                    column: column.name,
                  })}
                  onChange={(e) => setColumn(i, { unit: e.target.value })}
                />
              </div>
            </div>
          ) : (
            <p
              key={column.name}
              className="text-small text-[var(--text-primary)]"
            >
              <span className="font-medium">{column.name}</span>
              {": "}
              {column.meaning}
              {column.unit ? (
                <span className="text-[var(--text-muted)]">
                  {" "}
                  ({column.unit})
                </span>
              ) : null}
              {column.low_confidence ? (
                <span className="text-[var(--text-muted)]">
                  {" · "}
                  {t("dataroom.tableRules.uncertain", "uncertain")}
                </span>
              ) : null}
            </p>
          ),
        )}
      </div>
      {editable ? (
        <div className="mt-2 flex gap-1.5">
          {draft ? (
            <>
              <Button
                size="sm"
                disabled={saving || !valid || same(draft, saved)}
                onClick={save}
              >
                {t("dataroom.tableRules.save", "Save rules")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={saving}
                onClick={() => setDraft(null)}
              >
                {t("dataroom.tableRules.cancel", "Cancel")}
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setDraft(saved)}>
              {t("dataroom.tableRules.edit", "Edit rules")}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}
