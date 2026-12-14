import { formatShortDate } from "~/utils/format";

export function formatCellDate(iso: string, timeZone: string): { date: string; time: string } {
  const at = new Date(iso);
  // en-GB for a 00-23 clock: en-US with hour12 off can print midnight as 24.
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone }).format(at);
  return { date: formatShortDate(at.getTime(), timeZone), time };
}
