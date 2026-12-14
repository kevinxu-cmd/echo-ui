import type { LucideIcon } from "lucide-react";
import {
  Calculator,
  Code2,
  FileText,
  FolderOpen,
  FolderSearch,
  Globe,
  Landmark,
  Plug,
  Search,
  Telescope,
} from "lucide-react";
import { BRAND_LOGOS } from "~/components/icons/brand-logo-data";
import { GOOGLE_SERVICE_LOGOS, GoogleServiceIcon } from "~/components/agent/google-service-icons";

/**
 * Single source of truth for provider/tool icons across the app (dataroom
 * connectors, agent MCP catalog, connections, tool cards). Index by any of:
 * a backend provider slug (`google_gmail`), a connector tool id
 * (`github.list_issues`), or a dataroom hyphenated id (`google-drive`).
 *
 * Resolution order: official color logo URL (CDN) → Google product logo
 * (gstatic) → inline brand logo (Iconify "logos" set, committed in
 * brand-logo-data.ts) → Lucide fallback (generic tools only) → generic plug.
 * Every real product renders its actual website logo; Lucide is used only for
 * generic built-in tools that have no brand.
 */

/** Official full-color product logos not carried by the inline "logos" set —
 *  loaded from a public CDN, same approach as the Google product logos.
 *  Microsoft Office marks: Wikimedia Commons; the rest: VectorLogoZone. */
export const OFFICIAL_LOGO_URL: Record<string, string> = {
  // Google "G" mark for umbrella Google Workspace tool agents.
  google: "https://www.vectorlogo.zone/logos/google/google-icon.svg",
  outlook:
    "https://commons.wikimedia.org/wiki/Special:FilePath/Microsoft_Office_Outlook_(2018%E2%80%93present).svg",
  // Outlook Calendar ships under the Outlook product mark.
  ms_calendar:
    "https://commons.wikimedia.org/wiki/Special:FilePath/Microsoft_Office_Outlook_(2018%E2%80%93present).svg",
  sharepoint:
    "https://commons.wikimedia.org/wiki/Special:FilePath/Microsoft_Office_SharePoint_(2019%E2%80%93present).svg",
  excel:
    "https://commons.wikimedia.org/wiki/Special:FilePath/Microsoft_Office_Excel_(2019%E2%80%93present).svg",
  hubspot: "https://www.vectorlogo.zone/logos/hubspot/hubspot-icon.svg",
  stripe: "https://www.vectorlogo.zone/logos/stripe/stripe-icon.svg",
  smartsheet: "https://www.vectorlogo.zone/logos/smartsheet/smartsheet-icon.svg",
  workday: "https://www.vectorlogo.zone/logos/workday/workday-icon.svg",
  databricks: "https://www.vectorlogo.zone/logos/databricks/databricks-icon.svg",
  bigquery: "https://www.vectorlogo.zone/logos/google_bigquery/google_bigquery-icon.svg",
  gong: "https://www.vectorlogo.zone/logos/gongio/gongio-icon.svg",
};

/** Key-format normalization only — each entry maps a slug to the SAME brand's
 *  real logo (never a generic substitute): backend spelling / MCP wrappers. */
const ALIASES: Record<string, string> = {
  s3: "aws_s3",
  gmail: "google_gmail",
  mcp_github: "github",
  mcp_postgres: "postgresql",
  brave_search: "brave",
  // Tool-agent catalog / seeded icon_name spellings → brand logo keys.
  google_workspace: "google",
  microsoft_365: "microsoft",
  list_checks: "github",
};

/** Normalize any provider/tool key to the canonical underscore slug. */
export function normalizeProviderKey(raw: string): string {
  let key = raw.trim().toLowerCase();
  const dot = key.indexOf("."); // connector tool id: "{slug}.{action}"
  if (dot > 0) key = key.slice(0, dot);
  key = key.replace(/-/g, "_");
  return ALIASES[key] ?? key;
}

/** Generic built-in tools with no brand, plus NetSuite (no clean public color
 *  logo). Everything else resolves to a real brand logo above. */
const LUCIDE_FALLBACK: Record<string, LucideIcon> = {
  netsuite: Landmark,
  http: Globe,
  globe: Globe,
  web_search: Search,
  web_research: Telescope,
  calculator: Calculator,
  code_interpreter: Code2,
  file_reader: FileText,
  pdf: FileText,
  dataroom: FolderSearch,
  mcp_filesystem: FolderOpen,
};

export type ProviderIconProps = {
  /** Provider slug, connector tool id, or dataroom connector id. */
  slug: string;
  /** Width and height in pixels. */
  size?: number;
  className?: string;
};

/** Whether a slug resolves to a real mark rather than the generic plug. */
export function hasProviderMark(slug: string | null | undefined): boolean {
  if (!slug?.trim()) return false;
  const key = normalizeProviderKey(slug);
  return Boolean(
    OFFICIAL_LOGO_URL[key] || GOOGLE_SERVICE_LOGOS[key] || BRAND_LOGOS[key] || LUCIDE_FALLBACK[key],
  );
}

/**
 * The slug to draw a tool agent with: its own icon when that names a mark, else the
 * first provider it reaches. A provider's `icon_name` is often a Lucide name
 * (`hackernews` is `"newspaper"`), so it cannot be trusted as a slug on its own.
 */
export function providerMarkSlug(
  iconName: string | null | undefined,
  providers: readonly string[] | undefined,
): string | null {
  const icon = iconName?.trim() || null;
  if (icon && hasProviderMark(icon)) return icon;
  return providers?.find((slug) => hasProviderMark(slug))?.trim() || icon;
}

/**
 * The logo of an outside product Echo connects to, looked up by its provider
 * slug, a connector tool id, or a dataroom source id. A real product draws its
 * own logo; a generic tool falls back to a matching icon, and anything unknown
 * to a plug.
 */
export function ProviderIcon({ slug, size = 20, className }: ProviderIconProps) {
  const key = normalizeProviderKey(slug);

  // 1. Official color logo from a CDN (Office/HubSpot/Stripe/etc.). The box is
  // sized in CSS, not only by the attributes: the base `img { height: auto }`
  // rule beats the height attribute, which let a non-square logo (Excel is
  // 161x150) come out shorter than `size`. `contain` centers it in the square.
  const officialUrl = OFFICIAL_LOGO_URL[key];
  if (officialUrl) {
    return (
      <img
        src={officialUrl}
        alt=""
        aria-hidden
        width={size}
        height={size}
        loading="lazy"
        className={className}
        style={{ display: "block", flexShrink: 0, width: size, height: size, objectFit: "contain" }}
      />
    );
  }

  // 2. Google Workspace apps — official product logos (gstatic).
  if (GOOGLE_SERVICE_LOGOS[key]) {
    return <GoogleServiceIcon provider={key} size={size} className={className} />;
  }

  // 3. Inline brand logo. A single-color dark mark (GitHub, Linear, ...) carries
  // no fill of its own and paints in currentColor: its brand ink in light mode,
  // the foreground text color in dark, where the ink would vanish.
  const logo = BRAND_LOGOS[key];
  if (logo) {
    return (
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${logo.w} ${logo.h}`}
        className={className}
        fill={logo.ink ? "currentColor" : undefined}
        style={logo.ink ? { color: `light-dark(${logo.ink}, var(--text-primary))` } : undefined}
        role="img"
        aria-hidden
        focusable={false}
        dangerouslySetInnerHTML={{ __html: logo.body }}
      />
    );
  }

  // 4. Lucide fallback (Plug when unknown).
  const Fallback = LUCIDE_FALLBACK[key] ?? Plug;
  return <Fallback size={size} className={className} strokeWidth={1.75} aria-hidden />;
}
