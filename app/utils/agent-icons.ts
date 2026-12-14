import { icons, type LucideIcon } from "lucide-react";

/** Every Lucide icon name shipped in `lucide-react` (sorted for search). */
export const LUCIDE_ICON_NAMES = Object.keys(icons).sort() as readonly string[];

export type AgentIconName = string;

/** Quick picks shown before search / browse-all (lazy-friendly defaults). */
export const AGENT_ICON_POPULAR = [
  "Megaphone",
  "Bot",
  "BotMessageSquare",
  "Sparkles",
  "BriefcaseBusiness",
  "Wrench",
  "TrendingUp",
  "LineChart",
  "Scale",
  "Landmark",
  "Stethoscope",
  "GraduationCap",
  "BookOpen",
  "Shield",
  "HeartPulse",
  "Headset",
  "Package",
  "Crown",
  "Cog",
  "PencilLine",
  "Zap",
  "Star",
  "Rocket",
  "Globe",
] as const;

/** @deprecated Use `LUCIDE_ICON_NAMES` or `AGENT_ICON_POPULAR`. Kept for imports. */
export const AGENT_ICON_NAMES = AGENT_ICON_POPULAR;

export const DEFAULT_AGENT_ICON_NAME = "Megaphone";

/** One-click palette — any valid hex is also accepted via the custom picker. */
export const AGENT_COLOR_OPTIONS = [
  { id: "pink", hex: "#db2777", label: "Pink" },
  { id: "rose", hex: "#e11d48", label: "Rose" },
  { id: "red", hex: "#dc2626", label: "Red" },
  { id: "orange", hex: "#ea580c", label: "Orange" },
  { id: "amber", hex: "#d97706", label: "Amber" },
  { id: "yellow", hex: "#ca8a04", label: "Yellow" },
  { id: "lime", hex: "#65a30d", label: "Lime" },
  { id: "green", hex: "#16a34a", label: "Green" },
  { id: "emerald", hex: "#059669", label: "Emerald" },
  { id: "teal", hex: "#0d9488", label: "Teal" },
  { id: "cyan", hex: "#0891b2", label: "Cyan" },
  { id: "sky", hex: "#0284c7", label: "Sky" },
  { id: "blue", hex: "#2563eb", label: "Blue" },
  { id: "indigo", hex: "#4f46e5", label: "Indigo" },
  { id: "violet", hex: "#7c3aed", label: "Violet" },
  { id: "fuchsia", hex: "#c026d3", label: "Fuchsia" },
  { id: "slate", hex: "#475569", label: "Slate" },
  { id: "stone", hex: "#78716c", label: "Stone" },
] as const;

export const DEFAULT_AGENT_COLOR = AGENT_COLOR_OPTIONS[0]!.hex;

export function isValidAgentIconName(iconName: string): boolean {
  return iconName.trim() in icons;
}

export function resolveAgentLucideIcon(iconName: string | null | undefined): LucideIcon | null {
  const key = iconName?.trim();
  if (!key || !(key in icons)) return null;
  return icons[key as keyof typeof icons];
}

export function expandAgentIconHex(color: string): string | null {
  const value = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(value)) return value.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(value)) {
    const [, r, g, b] = value;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}

export function normalizeAgentIconColor(color: string | null | undefined): string {
  const expanded = expandAgentIconHex(color ?? "");
  if (expanded) return expanded;
  return DEFAULT_AGENT_COLOR;
}

/**
 * The colour an agent's glyph is actually painted in, or null when the agent
 * has no glyph of its own to colour.
 *
 * The rule is one line and it is the same line everywhere: a colour is only
 * worth borrowing when the agent configured an icon to wear it. An agent with
 * no icon falls back to a neutral placeholder glyph, and painting that in a
 * stored colour would claim an identity the agent has not chosen. Null says so
 * out loud, and each caller supplies its own ink for the fallback - a muted
 * glyph in one place, a neutral hover in another.
 */
export function agentGlyphAccent(
  iconName: string | null | undefined,
  color: string | null | undefined,
): string | null {
  return iconName ? normalizeAgentIconColor(color) : null;
}

export function isAgentPresetColor(color: string): boolean {
  const normalized = normalizeAgentIconColor(color);
  return AGENT_COLOR_OPTIONS.some((option) => option.hex.toLowerCase() === normalized);
}

export function normalizeAgentIconName(iconName: string | null | undefined): string {
  const key = iconName?.trim();
  if (key && key in icons) return key;
  return DEFAULT_AGENT_ICON_NAME;
}

export function filterLucideIconNames(query: string, limit = 200): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: string[] = [];
  for (const name of LUCIDE_ICON_NAMES) {
    if (name.toLowerCase().includes(q)) {
      out.push(name);
      if (out.length >= limit) break;
    }
  }
  return out;
}
