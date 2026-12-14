export type TimeZoneOption = { value: string; label: string };

const TIME_ZONE_OPTIONS: TimeZoneOption[] = [
  { value: "UTC", label: "UTC" },
  { value: "Pacific/Honolulu", label: "Honolulu" },
  { value: "America/Anchorage", label: "Anchorage" },
  { value: "America/Los_Angeles", label: "Los Angeles" },
  { value: "America/Denver", label: "Denver" },
  { value: "America/Chicago", label: "Chicago" },
  { value: "America/New_York", label: "New York" },
  { value: "America/Sao_Paulo", label: "São Paulo" },
  { value: "Europe/London", label: "London" },
  { value: "Europe/Paris", label: "Paris" },
  { value: "Europe/Berlin", label: "Berlin" },
  { value: "Africa/Johannesburg", label: "Johannesburg" },
  { value: "Asia/Dubai", label: "Dubai" },
  { value: "Asia/Kolkata", label: "Kolkata" },
  { value: "Asia/Singapore", label: "Singapore" },
  { value: "Asia/Shanghai", label: "Shanghai" },
  { value: "Asia/Taipei", label: "Taipei" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Australia/Sydney", label: "Sydney" },
];

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function timeZoneOffsetLabel(tz: string, atMs: number = Date.now()): string {
  if (tz === "UTC") return "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      timeZoneName: "shortOffset",
    }).formatToParts(new Date(atMs));
    const offset = parts.find((part) => part.type === "timeZoneName")?.value;
    if (!offset) return tz;
    return offset === "GMT" ? "UTC" : offset.replace(/^GMT/, "UTC");
  } catch {
    return tz;
  }
}

function timeZoneCity(tz: string): string {
  const known = TIME_ZONE_OPTIONS.find((option) => option.value === tz);
  if (known) return known.label;
  return tz.split("/").pop()?.replace(/_/g, " ") ?? tz;
}

export function timeZoneLabel(tz: string, atMs: number = Date.now()): string {
  const city = timeZoneCity(tz);
  const offset = timeZoneOffsetLabel(tz, atMs);
  return city === offset ? city : `${city} (${offset})`;
}

export function timeZoneSelectOptions(selected?: string | null): TimeZoneOption[] {
  const browser = browserTimeZone();
  const values = [browser, ...TIME_ZONE_OPTIONS.map((option) => option.value)];
  if (selected?.trim()) values.push(selected.trim());

  const seen = new Set<string>();
  const options: TimeZoneOption[] = [];
  for (const value of values) {
    if (seen.has(value) || !isValidTimeZone(value)) continue;
    seen.add(value);
    options.push({ value, label: timeZoneCity(value) });
  }
  return options;
}

function zoneOffsetMs(utcMs: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(utcMs));
  const at = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? "0");
  const asUtc = Date.UTC(
    at("year"),
    at("month") - 1,
    at("day"),
    at("hour") % 24,
    at("minute"),
    at("second"),
  );
  return asUtc - utcMs;
}

export function zonedMidnightMs(iso: string, tz: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const naive = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const guess = naive - zoneOffsetMs(naive, tz);
  return naive - zoneOffsetMs(guess, tz);
}

export function formatExportDateTime(value: string | number | null | undefined, tz: string): string {
  if (value == null || value === "") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const zone = isValidTimeZone(tz) ? tz : "UTC";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const at = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return `${at("year")}-${at("month")}-${at("day")} ${at("hour")}:${at("minute")}`;
}
