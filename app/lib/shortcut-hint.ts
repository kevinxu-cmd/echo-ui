/**
 * Keyboard hint text for the sidebar's Search item and the Recents header
 * (spec ai/FE/nav-runs-search-spec.md section 2.4).
 *
 * Import-free and side-effect-free: the platform string is a parameter, not a
 * `navigator` read, because the server has no navigator and React 19 does not
 * patch text on a hydration mismatch. Callers read `navigator.platform` inside
 * an effect and render "⌘K" until then.
 */

export function isApplePlatform(platform: string | null | undefined): boolean {
  if (!platform) return false;
  return /Mac|iPhone|iPad|iPod/.test(platform);
}

export function shortcutHintLabel(key: string, apple: boolean): string {
  return apple ? `⌘${key}` : `Ctrl ${key}`;
}
