const CSV_FORMULA_TRIGGER = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value == null) return "";
  const raw = String(value);
  const text = typeof value === "string" && CSV_FORMULA_TRIGGER.test(raw) ? `'${raw}` : raw;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export type Translate = (key: string, defaultValue: string) => string;

export type CsvExportContext = { t: Translate; timeZone: string };

export type CsvColumn = { key: string; label: string };

type ExportCell = string | number;

export type ExportTable = { columns: string[]; rows: ExportCell[][] };

export function columnLabels(columns: readonly CsvColumn[], t: Translate): string[] {
  return columns.map((column) => t(column.key, column.label));
}

export function tableCsv(table: ExportTable): string {
  return [table.columns, ...table.rows].map((cells) => cells.map(csvCell).join(",")).join("\n");
}
